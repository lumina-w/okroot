"""Account facts in the shape of the internal commercial contract (LW-STD-IPI 1.0.2).

Only allowlisted fields: never email, name, health conditions, body data,
scans or diary rows (SR-28). The id is the opaque `AccountKey.account_id`,
never `User.pk`.
"""

from datetime import datetime
from typing import Any

from django.core.exceptions import ObjectDoesNotExist
from django.utils import timezone

from apps.commercial.models import AccountKey

ACTIVE = "active"
DELETED = "deleted"
SUSPENDED = "suspended"
FREE = "free"


def iso(value: datetime | None) -> str | None:
    if value is None:
        return None
    return value.isoformat().replace("+00:00", "Z")


def account_status(*, is_active: bool, deletion_requested_at: datetime | None) -> str:
    """A pending deletion is `deleted`: the account is closed and only the purge remains."""
    if deletion_requested_at is not None:
        return DELETED
    return ACTIVE if is_active else SUSPENDED


def plan_state(user: Any) -> tuple[str, str]:
    """(`current_plan_code`, `current_subscription_status`) from `payments.Subscription`.

    Only a Pro plan still in force counts as a paid subscription; anything else,
    an expired Pro included, is the permanent free plan.
    """
    try:
        subscription = user.subscription
    except ObjectDoesNotExist:
        return FREE, FREE
    if subscription.is_pro:
        return "pro", "active"
    return FREE, FREE


def account_key(user: Any) -> AccountKey:
    """The user's key, created on first use for accounts older than this app."""
    try:
        return user.commercial_key
    except ObjectDoesNotExist:
        key, _ = AccountKey.objects.get_or_create(
            user=user, defaults={"updated_at": user.date_joined or timezone.now()}
        )
        return key


def account_snapshot(user: Any, key: AccountKey | None = None) -> dict[str, Any]:
    """The contract's `Account` object for a live user."""
    key = key or account_key(user)
    plan_code, subscription_status = plan_state(user)
    return {
        "id": str(key.account_id),
        "account_type": "individual",
        "status": account_status(
            is_active=user.is_active, deletion_requested_at=user.deletion_requested_at
        ),
        "created_at": iso(user.date_joined),
        "updated_at": iso(key.updated_at),
        "deleted_at": iso(user.deletion_requested_at),
        "erased": False,
        "country": None,
        "members_count": 1,
        "current_plan_code": plan_code,
        "current_subscription_status": subscription_status,
        "acquisition": None,
        "contact": None,
        "display_name": None,
    }
