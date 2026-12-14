"""Account lifecycle events from `User` and `Subscription` saves and deletes.

Receivers of Django model signals, so `users` and `payments` never import this
app. Saves run inside a transaction, so each event commits or rolls back with
the change it describes; `user.delete()` runs inside the collector's
transaction.

A plan change only moves `AccountKey.updated_at` (no event): subscription
events belong to the billing capability, which OKroot does not serve yet.
"""

from typing import Any

from django.utils import timezone

from apps.commercial.models import AccountKey, CommercialEventType
from apps.commercial.selectors.accounts import (
    DELETED,
    account_key,
    account_snapshot,
    account_status,
)
from apps.commercial.services.outbox import record_erasure, record_event

# Fields whose change can move the account status; saves that touch none of
# them (a profile edit, `is_pro`) cost no query and emit nothing.
STATUS_FIELDS = frozenset({"is_active", "deletion_requested_at"})
PLAN_FIELDS = frozenset({"plan", "status", "current_period_end"})
_PREVIOUS = "_commercial_previous_status"
_PREVIOUS_PLAN = "_commercial_previous_plan"
_ACCOUNT_ID = "_commercial_account_id"


def remember_previous_status(
    sender: Any, instance: Any, update_fields: Any = None, **_: Any
) -> None:
    if instance._state.adding:
        return
    if update_fields is not None and not STATUS_FIELDS.intersection(update_fields):
        return
    previous = (
        sender.objects.filter(pk=instance.pk)
        .values("is_active", "deletion_requested_at")
        .first()
    )
    if previous is not None:
        setattr(instance, _PREVIOUS, account_status(**previous))


def on_user_saved(sender: Any, instance: Any, created: bool, **_: Any) -> None:
    now = timezone.now()
    if created:
        key = AccountKey.objects.create(user=instance, updated_at=now)
        record_event(
            CommercialEventType.ACCOUNT_CREATED,
            key.account_id,
            account_snapshot(instance, key),
            now,
        )
        return
    previous = instance.__dict__.pop(_PREVIOUS, None)
    if previous is None:
        return
    current = account_status(
        is_active=instance.is_active,
        deletion_requested_at=instance.deletion_requested_at,
    )
    if current == previous:
        return
    key = _touch(instance, now)
    snapshot = account_snapshot(instance, key)
    if current == DELETED:
        record_event(CommercialEventType.ACCOUNT_DELETED, key.account_id, snapshot, now)
    else:
        snapshot["previous"] = {"status": previous}
        record_event(CommercialEventType.ACCOUNT_UPDATED, key.account_id, snapshot, now)


def remember_account_id(sender: Any, instance: Any, **_: Any) -> None:
    """Before the purge cascades `AccountKey` away, keep its id for the tombstone."""
    key = AccountKey.objects.filter(user_id=instance.pk).values_list(
        "account_id", flat=True
    )
    setattr(instance, _ACCOUNT_ID, key.first())


def on_user_deleted(sender: Any, instance: Any, **_: Any) -> None:
    account_id = instance.__dict__.pop(_ACCOUNT_ID, None)
    if account_id is None:
        return
    record_erasure(account_id, account_created_at=instance.date_joined)


def remember_previous_plan(
    sender: Any, instance: Any, update_fields: Any = None, **_: Any
) -> None:
    if instance._state.adding:
        return
    if update_fields is not None and not PLAN_FIELDS.intersection(update_fields):
        return
    previous = (
        sender.objects.filter(pk=instance.pk).values(*sorted(PLAN_FIELDS)).first()
    )
    if previous is not None:
        setattr(instance, _PREVIOUS_PLAN, previous)


def on_subscription_saved(sender: Any, instance: Any, created: bool, **_: Any) -> None:
    """A plan or status change moves the account's `updated_at`, so incremental sync sees it."""
    previous = instance.__dict__.pop(_PREVIOUS_PLAN, None)
    if created or previous is None:
        return
    if all(previous[name] == getattr(instance, name) for name in PLAN_FIELDS):
        return
    _touch(instance.user, timezone.now())


def _touch(user: Any, now: Any) -> AccountKey:
    key = account_key(user)
    AccountKey.objects.filter(pk=key.pk).update(updated_at=now)
    key.updated_at = now
    return key
