"""Business logic for subscriptions and payments.

Everything that talks to Stripe lives here — views only
orchestrate. External SDK calls are wrapped so they can be mocked in tests
(the providers are never hit in the suite).

Money flow, in short:
    checkout  -> provider hosted page -> user pays -> provider webhook
    webhook   -> verify signature -> activate_pro() -> user is Pro
    expiry    -> downgrade_expired_subscriptions() (cron) -> back to free
"""

import logging
from datetime import UTC, date, datetime, time, timedelta

import stripe
from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.mail import send_mail
from django.db import transaction
from django.db.models import F
from django.utils import timezone

from apps.payments.constants import (
    FREE_MONTHLY_SCAN_LIMIT,
    PRO_PERIOD_DAYS,
    STRIPE_CURRENCY,
)
from apps.payments.models import Subscription

logger = logging.getLogger("apps.payments.services")

User = get_user_model()


class ScanQuotaExceeded(Exception):
    """Raised when a free-tier user has used their monthly scan allowance."""


# ---------------------------------------------------------------------------
# SDK clients (thin wrappers so tests can patch them)
# ---------------------------------------------------------------------------


def _stripe():
    stripe.api_key = settings.STRIPE_SECRET_KEY
    return stripe


def _pro_price_cents():
    return int(round(float(settings.PRO_PRICE_USD) * 100))


# ---------------------------------------------------------------------------
# Subscription state
# ---------------------------------------------------------------------------


def get_subscription(user):
    """Return ``user``'s subscription, creating a free one if missing.

    Users created before this app existed have no row; this keeps the read
    endpoints from 404-ing on them.
    """
    subscription, _ = Subscription.objects.get_or_create(
        user=user,
        defaults={
            "plan": Subscription.PLAN_FREE,
            "status": Subscription.STATUS_ACTIVE,
        },
    )
    return subscription


# ---------------------------------------------------------------------------
# Monthly scan quota (calendar month, UTC)
# ---------------------------------------------------------------------------


def _current_period_start():
    """First day of the current calendar month (UTC date)."""
    return timezone.now().astimezone(UTC).date().replace(day=1)


def _next_period_start(d):
    """First day of the calendar month after ``d``."""
    if d.month == 12:
        return date(d.year + 1, 1, 1)
    return date(d.year, d.month + 1, 1)


def scan_period_resets_at():
    """When the current quota window ends: 1st of next month, 00:00:00 UTC."""
    nxt = _next_period_start(_current_period_start())
    return datetime.combine(nxt, time.min, tzinfo=UTC)


def reset_scan_period_if_needed(subscription):
    """Zero the counter when the stored period predates the current month.

    Lazy reset — called by every quota read/write so no cron is needed.
    Returns the (possibly mutated) subscription.
    """
    period_start = _current_period_start()
    if subscription.scans_period_start != period_start:
        subscription.scans_used = 0
        subscription.scans_period_start = period_start
        subscription.save(
            update_fields=["scans_used", "scans_period_start", "updated_at"]
        )
    return subscription


def monthly_scan_limit(subscription):
    """Free-tier monthly cap, or ``None`` for Pro (unlimited)."""
    return None if subscription.is_pro else FREE_MONTHLY_SCAN_LIMIT


def scans_remaining(subscription):
    """Scans left this month, or ``None`` for Pro (unlimited)."""
    if subscription.is_pro:
        return None
    return max(0, FREE_MONTHLY_SCAN_LIMIT - subscription.scans_used)


def check_scan_quota(user):
    """Guard before a scan: raise ``ScanQuotaExceeded`` if the free cap is hit.

    Applies the lazy monthly reset first. Pro users always pass. Does NOT
    consume quota — call ``increment_scan_usage`` once a scan actually runs.
    """
    subscription = get_subscription(user)
    reset_scan_period_if_needed(subscription)
    if not subscription.is_pro and subscription.scans_used >= FREE_MONTHLY_SCAN_LIMIT:
        raise ScanQuotaExceeded()
    return subscription


def increment_scan_usage(user):
    """Consume one scan from the user's monthly allowance.

    Applies the lazy reset, then increments the counter with an atomic
    ``F`` update so concurrent scans can't lose an increment. Called only
    after a scan is genuinely performed — not on idempotency replays or when
    the analysis falls back to an error result. Prefer ``reserve_scan_quota``
    in the request path: it also enforces the cap under a row lock.
    """
    subscription = get_subscription(user)
    reset_scan_period_if_needed(subscription)
    Subscription.objects.filter(pk=subscription.pk).update(
        scans_used=F("scans_used") + 1, updated_at=timezone.now()
    )
    subscription.refresh_from_db(fields=["scans_used", "updated_at"])
    return subscription


@transaction.atomic
def reserve_scan_quota(user):
    """Atomically reserve one scan, raising ``ScanQuotaExceeded`` at the cap.

    Locks the subscription row, applies the lazy monthly reset, then either
    consumes a scan (Pro, or free under the cap) or raises. Reserving up-front
    — before the slow model call — closes the check-then-increment race a
    separate ``check_scan_quota`` + later increment would leave open: N
    concurrent requests serialize on the lock, so the cap can never be
    oversubscribed. Refund with ``refund_scan_quota`` if the scan never runs.
    """
    get_subscription(user)  # ensure a row exists before locking it
    subscription = Subscription.objects.select_for_update().get(user=user)
    reset_scan_period_if_needed(subscription)
    if not subscription.is_pro and subscription.scans_used >= FREE_MONTHLY_SCAN_LIMIT:
        raise ScanQuotaExceeded()
    subscription.scans_used += 1
    subscription.save(update_fields=["scans_used", "updated_at"])
    return subscription


def refund_scan_quota(user):
    """Return one reserved scan to the allowance, floored at zero.

    Used when a reserved scan never actually ran (e.g. the model call failed
    and the analysis fell back to an error result). Atomic ``F`` decrement.
    """
    Subscription.objects.filter(user=user, scans_used__gt=0).update(
        scans_used=F("scans_used") - 1, updated_at=timezone.now()
    )


def activate_pro(*, user, payment_method, external_subscription_id):
    """Flip ``user`` to an active Pro subscription for one billing period.

    Idempotent by ``external_subscription_id``: a webhook redelivered with an
    id already recorded on an active Pro subscription is a no-op, so paying
    once never grants two periods. Mirrors the plan onto ``User.is_pro`` (a
    user-facing cache exposed in the profile); the scanner quota itself keys
    off ``Subscription.is_pro`` via ``check_scan_quota``.
    """
    subscription = get_subscription(user)

    if (
        subscription.is_pro
        and subscription.external_subscription_id == external_subscription_id
    ):
        logger.info(
            "payments.activate.duplicate user=%s external_id=%s",
            user.pk,
            external_subscription_id,
        )
        return subscription

    now = timezone.now()
    subscription.plan = Subscription.PLAN_PRO
    subscription.status = Subscription.STATUS_ACTIVE
    subscription.payment_method = payment_method
    subscription.external_subscription_id = external_subscription_id
    subscription.current_period_start = now
    subscription.current_period_end = now + timedelta(days=PRO_PERIOD_DAYS)
    subscription.save()

    if not user.is_pro:
        user.is_pro = True
        user.save(update_fields=["is_pro"])

    logger.info(
        "payments.activate.success user=%s method=%s external_id=%s period_end=%s",
        user.pk,
        payment_method,
        external_subscription_id,
        subscription.current_period_end.isoformat(),
    )
    return subscription


# ---------------------------------------------------------------------------
# Checkout
# ---------------------------------------------------------------------------


def create_stripe_checkout(*, user, plan):
    """Create a Stripe Checkout Session and return its hosted URL.

    ``client_reference_id`` carries our user id for the webhook. Uses a
    recurring monthly USD price so Stripe handles renewal billing.
    """
    client = _stripe()
    session = client.checkout.Session.create(
        mode="subscription",
        line_items=[
            {
                "price_data": {
                    "currency": STRIPE_CURRENCY,
                    "product_data": {"name": "OKroot Pro"},
                    "unit_amount": _pro_price_cents(),
                    "recurring": {"interval": "month"},
                },
                "quantity": 1,
            }
        ],
        client_reference_id=str(user.id),
        customer_email=user.email,
        metadata={"user_id": str(user.id)},
        # Copied onto the subscription, so every renewal invoice can be
        # mapped back to the account (see ``_stripe_invoice_user``).
        subscription_data={"metadata": {"user_id": str(user.id)}},
        success_url=settings.PAYMENTS_SUCCESS_URL,
        cancel_url=settings.PAYMENTS_CANCEL_URL,
    )
    checkout_url = session.get("url") if isinstance(session, dict) else session.url
    if not checkout_url:
        logger.error("payments.checkout.stripe.no_url user=%s", user.pk)
        raise ValueError("Stripe no devolvió una URL de checkout.")

    session_id = session.get("id") if isinstance(session, dict) else session.id
    logger.info(
        "payments.checkout.stripe.created user=%s session_id=%s", user.pk, session_id
    )
    return checkout_url


# ---------------------------------------------------------------------------
# Webhook verification + processing
# ---------------------------------------------------------------------------


def verify_and_parse_stripe_event(*, payload, sig_header):
    """Verify a Stripe webhook signature and return the parsed event.

    Delegates to ``stripe.Webhook.construct_event`` (HMAC over the raw body
    with the endpoint secret). Returns ``None`` if verification fails so the
    view can answer 400 without leaking why.
    """
    client = _stripe()
    try:
        event = client.Webhook.construct_event(
            payload, sig_header, settings.STRIPE_WEBHOOK_SECRET
        )
        # stripe>=15 returns StripeObject instances that are not dicts, so
        # nested ``.get`` calls in process_stripe_webhook would raise.
        return event.to_dict() if hasattr(event, "to_dict") else event
    except Exception as exc:  # ValueError (bad payload) or SignatureVerificationError
        logger.warning("payments.webhook.stripe.invalid_signature error=%s", exc)
        return None


def process_stripe_webhook(*, event):
    """Act on a verified Stripe event.

    ``checkout.session.completed`` grants Pro, ``invoice.paid`` extends it to
    the period Stripe just billed; failure events are logged only.
    The session's ``client_reference_id`` (or metadata) maps back to our user.
    """
    event_type = event.get("type") if isinstance(event, dict) else event["type"]
    data_object = event["data"]["object"]

    if event_type == "checkout.session.completed":
        user_id = data_object.get("client_reference_id") or (
            data_object.get("metadata") or {}
        ).get("user_id")
        user = User.objects.filter(pk=user_id).first()
        if user is None:
            logger.warning(
                "payments.webhook.stripe.no_user event=%s ref=%s",
                event_type,
                user_id,
            )
            return None
        external_id = str(
            data_object.get("subscription") or data_object.get("id") or ""
        )
        return activate_pro(
            user=user,
            payment_method=Subscription.PAYMENT_STRIPE,
            external_subscription_id=external_id,
        )

    if event_type == "invoice.paid":
        return renew_stripe_subscription(invoice=data_object)

    if event_type in ("charge.failed", "invoice.payment_failed"):
        logger.info("payments.webhook.stripe.payment_failed event=%s", event_type)
        return None

    logger.info("payments.webhook.stripe.unhandled event=%s", event_type)
    return None


def _stripe_invoice_subscription(invoice):
    """Return ``(subscription_id, metadata)`` from a Stripe invoice.

    Stripe moved these fields under ``parent.subscription_details`` in newer
    API versions; older ones keep ``subscription`` and
    ``subscription_details`` at the top level. Both shapes are read.
    """
    parent = (invoice.get("parent") or {}).get("subscription_details") or {}
    legacy = invoice.get("subscription_details") or {}
    subscription_id = parent.get("subscription") or invoice.get("subscription")
    if isinstance(subscription_id, dict):
        subscription_id = subscription_id.get("id")
    metadata = parent.get("metadata") or legacy.get("metadata") or {}
    return str(subscription_id or ""), metadata


def _stripe_invoice_period(invoice):
    """Return the billed ``(start, end)`` from the invoice lines, or None."""
    lines = (invoice.get("lines") or {}).get("data") or []
    periods = [line.get("period") or {} for line in lines]
    periods = [p for p in periods if p.get("start") and p.get("end")]
    if not periods:
        return None
    start = min(p["start"] for p in periods)
    end = max(p["end"] for p in periods)
    return datetime.fromtimestamp(start, tz=UTC), datetime.fromtimestamp(end, tz=UTC)


def _stripe_invoice_user(subscription_id, metadata):
    """Map a renewal invoice to our user: by subscription id, then metadata."""
    local = (
        Subscription.objects.filter(external_subscription_id=subscription_id)
        .select_related("user")
        .first()
    )
    if local is not None:
        return local.user
    user_id = metadata.get("user_id")
    return User.objects.filter(pk=user_id).first() if user_id else None


def renew_stripe_subscription(*, invoice):
    """Extend Pro to the period a paid Stripe invoice covers.

    Handles both the first invoice and every monthly renewal. The new end is
    Stripe's own ``period.end``, so a redelivered or out-of-order invoice can
    only keep or move the end forward, never grant extra time; one whose
    period already ended is ignored. Reactivates a
    subscription the expiry cron already downgraded (Stripe can bill a little
    after our local window closed). A user pending account deletion is never
    renewed: their renewal was cancelled and the account is about to go.
    """
    subscription_id, metadata = _stripe_invoice_subscription(invoice)
    period = _stripe_invoice_period(invoice)
    if (
        not subscription_id.startswith("sub_")
        or period is None
        or period[1] <= timezone.now()
    ):
        logger.info(
            "payments.webhook.stripe.invoice_ignored invoice=%s",
            invoice.get("id"),
        )
        return None

    user = _stripe_invoice_user(subscription_id, metadata)
    if user is None:
        logger.warning(
            "payments.webhook.stripe.invoice_no_user invoice=%s subscription=%s",
            invoice.get("id"),
            subscription_id,
        )
        return None
    period_start, period_end = period
    if user.deletion_requested_at:
        logger.info("payments.webhook.stripe.invoice_pending_deletion user=%s", user.pk)
        return None

    with transaction.atomic():
        get_subscription(user)
        subscription = Subscription.objects.select_for_update().get(user=user)
        same = subscription.external_subscription_id == subscription_id
        if (
            same
            and subscription.is_pro
            and subscription.current_period_end
            and subscription.current_period_end >= period_end
        ):
            logger.info(
                "payments.webhook.stripe.invoice_duplicate user=%s invoice=%s",
                user.pk,
                invoice.get("id"),
            )
            return subscription

        subscription.plan = Subscription.PLAN_PRO
        subscription.status = Subscription.STATUS_ACTIVE
        subscription.payment_method = Subscription.PAYMENT_STRIPE
        subscription.external_subscription_id = subscription_id
        subscription.current_period_start = period_start
        subscription.current_period_end = period_end
        subscription.save()

    if not user.is_pro:
        user.is_pro = True
        user.save(update_fields=["is_pro"])

    logger.info(
        "payments.webhook.stripe.renewed user=%s subscription=%s period_end=%s",
        user.pk,
        subscription_id,
        period_end.isoformat(),
    )
    return subscription


# ---------------------------------------------------------------------------
# Auto-renewal / downgrade (run by the expire_subscriptions command)
# ---------------------------------------------------------------------------


def downgrade_expired_subscriptions():
    """Downgrade every Pro subscription whose period has ended.

    Flips the row to free/expired, clears ``User.is_pro``, and emails the user
    to renew. Returns the number downgraded. Email failures are swallowed so
    one bad address never blocks the rest.
    """
    now = timezone.now()
    expired = Subscription.objects.filter(
        plan=Subscription.PLAN_PRO,
        status=Subscription.STATUS_ACTIVE,
        current_period_end__lt=now,
    ).select_related("user")

    count = 0
    for subscription in expired:
        subscription.plan = Subscription.PLAN_FREE
        subscription.status = Subscription.STATUS_EXPIRED
        subscription.save(update_fields=["plan", "status", "updated_at"])

        user = subscription.user
        if user.is_pro:
            user.is_pro = False
            user.save(update_fields=["is_pro"])

        _notify_expired(user)
        count += 1
        logger.info("payments.subscription.expired user=%s", user.pk)

    logger.info("payments.subscription.downgrade_run count=%s", count)
    return count


def _notify_expired(user):
    try:
        send_mail(
            subject="Tu suscripción Pro expiró · OKroot",
            message=(
                f"Hola {user.name},\n\n"
                "Tu suscripción Pro venció y tu cuenta volvió al plan gratuito. "
                "Para seguir con escaneos ilimitados, renovala desde la app.\n\n"
                "¡Gracias por usar OKroot!"
            ),
            from_email=settings.DEFAULT_FROM_EMAIL,
            recipient_list=[user.email],
            fail_silently=True,
        )
    except Exception as exc:
        logger.warning(
            "payments.subscription.email_failed user=%s error=%s", user.pk, exc
        )


# ---------------------------------------------------------------------------
# Account deletion
# ---------------------------------------------------------------------------


def cancel_stripe_renewal(user):
    """Stop future Stripe charges for ``user`` without refunding the period.

    Sets ``cancel_at_period_end`` on the Stripe subscription, so the paid
    period runs out and Stripe never bills the card again. A no-op for free
    users, manually granted Pro and rows without a Stripe
    subscription id. Returns True when Stripe was called.

    Raises ``stripe.StripeError`` when the call fails, so the caller can abort
    the deletion instead of leaving an orphaned recurring charge.
    """
    subscription = Subscription.objects.filter(user=user).first()
    if (
        subscription is None
        or subscription.payment_method != Subscription.PAYMENT_STRIPE
        or not (subscription.external_subscription_id or "").startswith("sub_")
    ):
        return False

    _stripe().Subscription.modify(
        subscription.external_subscription_id, cancel_at_period_end=True
    )
    logger.info(
        "payments.stripe.renewal_cancelled user=%s external_id=%s",
        user.pk,
        subscription.external_subscription_id,
    )
    return True
