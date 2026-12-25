"""
Offline-first batch sync.

The frontend buffers operations made while offline (scans, diary entries, health
logs, recipe favorites, shopping and market items). Each operation carries a client-generated UUID
(`idempotency_key`). When the device comes back online it POSTs the queue
to ``/api/sync/batch/``. This module fans the operations out to the existing
per-app services and writes a row in :class:`PendingOperation` for each attempt.

Creates are idempotent in the per-app ``services.py`` files, which also cover
the direct endpoints. Updates and deletes have no row of their own to carry the
key, so here an operation and its ``synced`` row commit together, and a key that
is already synced is answered without running the operation again.
"""

from __future__ import annotations

import logging
import uuid
from typing import Any

from django.db import transaction
from django.http import Http404
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import serializers as drf_serializers

from apps.diary.models import DailyHealthLog
from apps.diary.serializers import (
    DailyHealthLogSerializer,
    MealEntrySerializer,
    MealEntryWriteSerializer,
)
from apps.diary.services import (
    create_meal_entry_for_user,
    get_meal_entry_for_user,
    save_health_log_for_user,
)
from apps.market.serializers import MarketItemSerializer, MarketItemWriteSerializer
from apps.market.services import get_market_item_for_user
from apps.payments.permissions import PRO_REQUIRED_ERROR
from apps.payments.services import get_subscription
from apps.recipes.models import RecipeFavorite
from apps.recipes.serializers import (
    RecipeFavoriteSerializer,
    ShoppingListItemCreateSerializer,
    ShoppingListItemSerializer,
    ShoppingListItemUpdateSerializer,
)
from apps.recipes.services import (
    create_shopping_item_for_user,
    delete_shopping_item_for_user,
    favorite_recipe_for_user,
    get_available_recipes_for_user,
    get_shopping_item_for_user,
    unfavorite_recipe_for_user,
    update_shopping_item_for_user,
)
from apps.scanner.serializers import ScanEntryCreateSerializer, ScanEntrySerializer
from apps.scanner.services import analyze_scan_image
from apps.sync.models import PendingOperation

logger = logging.getLogger(__name__)


class _OperationError(Exception):
    """Raised inside a handler to signal a per-op failure (not a 5xx)."""


# PendingOperation.result_id is a positive 32-bit integer.
_MAX_RESULT_ID = 2**31 - 1


def _coerce_uuid(value: Any, field: str = "idempotency_key") -> uuid.UUID:
    if isinstance(value, uuid.UUID):
        return value
    try:
        return uuid.UUID(str(value))
    except (ValueError, TypeError, AttributeError) as exc:
        raise _OperationError(f"{field} must be a valid UUID.") from exc


def _coerce_id(value: Any, field: str) -> int:
    try:
        return drf_serializers.IntegerField().run_validation(value)
    except drf_serializers.ValidationError as exc:
        raise _OperationError(f"{field} must be an integer.") from exc


def _payload_op(payload: dict, allowed: tuple[str, ...], default: str | None = None):
    op = payload.get("op", default)
    if op not in allowed:
        raise _OperationError(f"Unsupported op: {op!r}.")
    return op


def _validated(serializer):
    if not serializer.is_valid():
        raise _OperationError(_first_error(serializer.errors))
    return serializer


def _deleted(entity_id: int | None) -> dict:
    return {"deleted": True, "id": entity_id}


def _handle_scan(*, user, payload: dict, idempotency_key: uuid.UUID):
    serializer = ScanEntryCreateSerializer(
        data={**payload, "idempotency_key": str(idempotency_key)}
    )
    if not serializer.is_valid():
        raise _OperationError(_first_error(serializer.errors))
    try:
        entry = analyze_scan_image(
            user=user,
            image_base64=serializer.validated_data["image_base64"],
            media_type=serializer.validated_data["media_type"],
            idempotency_key=idempotency_key,
        )
    except ValueError as exc:
        raise _OperationError(str(exc)) from exc
    return entry.pk, ScanEntrySerializer(entry).data


_MEAL_CONTROL_FIELDS = {
    "op",
    "backend_id",
    "entry_idempotency_key",
    "idempotency_key",
}


def _handle_meal(*, user, payload: dict, idempotency_key: uuid.UUID):
    """
    create (default, for queues saved before ``op`` existed) | update | delete.

    The operation key identifies the entry on create. An update or delete has
    its own key and finds the entry by ``backend_id``, then by
    ``entry_idempotency_key``, which works before the client knows the pk.
    """
    op = _payload_op(payload, ("create", "update", "delete"), default="create")
    if op == "create":
        return _create_meal(user=user, payload=payload, idempotency_key=idempotency_key)

    backend_id = payload.get("backend_id")
    entry_key = payload.get("entry_idempotency_key")
    if backend_id is None and entry_key is None:
        raise _OperationError("backend_id or entry_idempotency_key is required.")
    if backend_id is not None:
        backend_id = _coerce_id(backend_id, "backend_id")
    if entry_key is not None:
        entry_key = _coerce_uuid(entry_key, "entry_idempotency_key")
    entry = get_meal_entry_for_user(
        user=user, backend_id=backend_id, idempotency_key=entry_key
    )

    if op == "delete":
        if entry is None:
            return backend_id, _deleted(backend_id)
        entry_id = entry.pk
        entry.delete()
        return entry_id, _deleted(entry_id)

    if entry is None:
        raise _OperationError("Meal entry not found.")
    fields = {k: v for k, v in payload.items() if k not in _MEAL_CONTROL_FIELDS}
    _validated(MealEntryWriteSerializer(entry, data=fields, partial=True)).save()
    entry.refresh_from_db()
    return entry.pk, MealEntrySerializer(entry).data


def _create_meal(*, user, payload: dict, idempotency_key: uuid.UUID):
    serializer = MealEntryWriteSerializer(
        data={**payload, "idempotency_key": str(idempotency_key)}
    )
    if not serializer.is_valid():
        raise _OperationError(_first_error(serializer.errors))

    validated_data = dict(serializer.validated_data)
    validated_data.pop("idempotency_key", None)
    entry = create_meal_entry_for_user(
        user=user,
        validated_data=validated_data,
        idempotency_key=idempotency_key,
    )
    return entry.pk, MealEntrySerializer(entry).data


def _handle_favorite(*, user, payload: dict, idempotency_key: uuid.UUID):
    op = _payload_op(payload, ("add", "remove"), default="add")
    recipe_id = payload.get("recipe_id") or payload.get("recipe")
    if recipe_id is None:
        raise _OperationError("recipe_id is required.")
    recipe_id = _coerce_id(recipe_id, "recipe_id")

    if op == "remove":
        favorite_id = unfavorite_recipe_for_user(user=user, recipe_id=recipe_id)
        return favorite_id, _deleted(favorite_id)

    try:
        recipe = get_object_or_404(
            get_available_recipes_for_user(user=user), pk=recipe_id
        )
    except Http404 as exc:
        raise _OperationError(
            f"Recipe {recipe_id} not found or not available."
        ) from exc
    favorite, _ = favorite_recipe_for_user(
        user=user, recipe=recipe, idempotency_key=idempotency_key
    )
    return favorite.pk, RecipeFavoriteSerializer(favorite).data


_SHOPPING_ITEM_FIELDS = {"op", "backend_id", "idempotency_key"}


def _handle_shopping(*, user, payload: dict, idempotency_key: uuid.UUID):
    """
    Shopping-list handler: ``payload["op"]`` is create | update | delete.

    Note: ``idempotency_key`` here is the *operation*-level key (used by the
    audit log). The *item*-level idempotency_key lives in ``payload`` and is
    the stable identity used for create idempotency and lookups. Rotation is
    client-side: ``is_rotative`` / ``rotation_index`` are stored verbatim.
    """
    op = _payload_op(payload, ("create", "update", "delete"))

    backend_id = payload.get("backend_id")
    if backend_id is not None:
        backend_id = _coerce_id(backend_id, "backend_id")
    raw_item_key = payload.get("idempotency_key")
    fields = {k: v for k, v in payload.items() if k not in _SHOPPING_ITEM_FIELDS}

    if op == "create":
        if raw_item_key is None:
            raise _OperationError("payload.idempotency_key is required for create.")
        item_key = _coerce_uuid(raw_item_key)
        serializer = ShoppingListItemCreateSerializer(
            data={**fields, "idempotency_key": str(item_key)}
        )
        if not serializer.is_valid():
            raise _OperationError(_first_error(serializer.errors))
        validated = dict(serializer.validated_data)
        validated.pop("idempotency_key", None)
        item, _ = create_shopping_item_for_user(
            user=user, validated_data=validated, idempotency_key=item_key
        )
        return item.pk, ShoppingListItemSerializer(item).data

    # update / delete: locate by backend_id, then fall back to item key.
    item_key = _coerce_uuid(raw_item_key) if raw_item_key is not None else None
    item = get_shopping_item_for_user(
        user=user, backend_id=backend_id, idempotency_key=item_key
    )

    if op == "update":
        if item is None:
            raise _OperationError("Shopping item not found.")
        serializer = ShoppingListItemUpdateSerializer(data=fields, partial=True)
        if not serializer.is_valid():
            raise _OperationError(_first_error(serializer.errors))
        item = update_shopping_item_for_user(
            user=user, item=item, validated_data=dict(serializer.validated_data)
        )
        return item.pk, ShoppingListItemSerializer(item).data

    # op == "delete": hard delete, idempotent — a missing item is still OK.
    deleted_id = item.pk if item is not None else backend_id
    delete_shopping_item_for_user(user=user, item=item)
    return deleted_id, _deleted(deleted_id)


def _handle_health(*, user, payload: dict, idempotency_key: uuid.UUID):
    """Upsert by (user, date); absent fields keep their value, null clears."""
    if payload.get("date") is None:
        raise _OperationError("date is required.")
    # The column is not nullable: its empty value is "".
    if "notes" in payload and payload["notes"] is None:
        payload = {**payload, "notes": ""}
    fields = dict(_validated(DailyHealthLogSerializer(data=payload)).validated_data)
    log, _ = save_health_log_for_user(
        user=user, date=fields.pop("date"), validated_data=fields
    )
    log.refresh_from_db()
    return log.pk, DailyHealthLogSerializer(log).data


def _handle_market(*, user, payload: dict, idempotency_key: uuid.UUID):
    """
    update | delete, Pro only. Creating needs a connection: the week is built
    online.
    """
    if not get_subscription(user).is_pro:
        raise _OperationError(PRO_REQUIRED_ERROR)
    op = _payload_op(payload, ("update", "delete"))
    if payload.get("backend_id") is None:
        raise _OperationError("backend_id is required.")
    item_id = _coerce_id(payload["backend_id"], "backend_id")
    item = get_market_item_for_user(user=user, item_id=item_id)

    if op == "delete":
        if item is not None:
            item.delete()
        return item_id, _deleted(item_id)

    if item is None:
        raise _OperationError("Market item not found.")
    fields = {k: v for k, v in payload.items() if k not in {"op", "backend_id"}}
    _validated(MarketItemWriteSerializer(item, data=fields, partial=True)).save()
    item.refresh_from_db()
    return item.pk, MarketItemSerializer(item).data


_HANDLERS = {
    PendingOperation.OP_SCAN: _handle_scan,
    PendingOperation.OP_MEAL: _handle_meal,
    PendingOperation.OP_FAVORITE: _handle_favorite,
    PendingOperation.OP_SHOPPING: _handle_shopping,
    PendingOperation.OP_HEALTH: _handle_health,
    PendingOperation.OP_MARKET: _handle_market,
}


def _current_result(*, user, op_type: str, entity_id: int | None) -> dict:
    """Entity a replayed operation acted on, as it is now."""
    entity = None
    if entity_id is not None:
        if op_type == PendingOperation.OP_MEAL:
            entity = get_meal_entry_for_user(user=user, backend_id=entity_id)
            serializer = MealEntrySerializer
        elif op_type == PendingOperation.OP_FAVORITE:
            entity = RecipeFavorite.objects.filter(user=user, pk=entity_id).first()
            serializer = RecipeFavoriteSerializer
        elif op_type == PendingOperation.OP_SHOPPING:
            entity = get_shopping_item_for_user(user=user, backend_id=entity_id)
            serializer = ShoppingListItemSerializer
        elif op_type == PendingOperation.OP_HEALTH:
            entity = DailyHealthLog.objects.filter(user=user, pk=entity_id).first()
            serializer = DailyHealthLogSerializer
        else:
            entity = get_market_item_for_user(user=user, item_id=entity_id)
            serializer = MarketItemSerializer
    return serializer(entity).data if entity is not None else _deleted(entity_id)


def _apply_once(
    *, user, op_type: str, endpoint: str, payload: dict, idempotency_key: uuid.UUID
) -> dict:
    """Run the operation and mark its key as synced in one transaction.

    The ledger row is locked first, so a concurrent replay waits and then takes
    the already-synced path. A failure rolls everything back.
    """
    with transaction.atomic():
        PendingOperation.objects.get_or_create(
            idempotency_key=idempotency_key,
            defaults={
                "user": user,
                "operation_type": op_type,
                "endpoint": endpoint,
                "status": PendingOperation.STATUS_FAILED,
            },
        )
        record = PendingOperation.objects.select_for_update().get(
            idempotency_key=idempotency_key
        )
        synced = record.status == PendingOperation.STATUS_SYNCED
        if record.user_id != user.pk or (synced and record.operation_type != op_type):
            raise _OperationError("idempotency_key was already used.")
        if synced:
            return _current_result(
                user=user, op_type=op_type, entity_id=record.result_id
            )

        result_id, result = _HANDLERS[op_type](
            user=user, payload=payload, idempotency_key=idempotency_key
        )
        record.operation_type = op_type
        record.endpoint = endpoint
        record.status = PendingOperation.STATUS_SYNCED
        # A delete echoes the client's id, which may be a temporary one.
        record.result_id = (
            result_id if result_id and 0 < result_id <= _MAX_RESULT_ID else None
        )
        record.error = ""
        record.synced_at = timezone.now()
        record.save()
        return result


def _first_error(errors) -> str:
    if isinstance(errors, dict):
        for field, msgs in errors.items():
            if isinstance(msgs, list) and msgs:
                return f"{field}: {msgs[0]}"
            return f"{field}: {msgs}"
    if isinstance(errors, list) and errors:
        return str(errors[0])
    return str(errors)


def process_batch(*, user, operations: list[dict]) -> dict:
    """
    Process a list of pending operations in FIFO order.

    Each operation is a dict::

        {
            "type": "scan" | "meal" | "favorite" | "shopping" | "health" | "market",
            "endpoint": "/api/scanner/analyze/",
            "payload": { ... },
            "idempotency_key": "<uuid>"
        }

    Returns ``{"synced": [...], "failed": [...]}``. Per-operation errors do
    not abort the batch — only an auth failure (handled at the view layer)
    short-circuits processing.
    """
    synced: list[dict] = []
    failed: list[dict] = []

    logger.info(
        "sync.batch.start user=%s count=%d at=%s",
        user.pk,
        len(operations),
        timezone.now().isoformat(),
    )

    for index, op in enumerate(operations):
        op_type = op.get("type")
        endpoint = op.get("endpoint", "")
        payload = op.get("payload") or {}
        raw_key = op.get("idempotency_key")
        idempotency_key: uuid.UUID | None = None

        try:
            if raw_key is None:
                raise _OperationError("idempotency_key is required.")
            idempotency_key = _coerce_uuid(raw_key)

            if op_type not in _HANDLERS:
                raise _OperationError(f"Unsupported operation type: {op_type!r}.")
            if not isinstance(payload, dict):
                raise _OperationError("payload must be an object.")

            if op_type == PendingOperation.OP_SCAN:
                # Calls the model and holds the quota on its own: it must not
                # keep a transaction open, and its service is idempotent.
                result_id, result_data = _handle_scan(
                    user=user, payload=payload, idempotency_key=idempotency_key
                )
                _record(
                    user=user,
                    idempotency_key=idempotency_key,
                    op_type=op_type,
                    endpoint=endpoint,
                    status=PendingOperation.STATUS_SYNCED,
                    result_id=result_id,
                )
            else:
                result_data = _apply_once(
                    user=user,
                    op_type=op_type,
                    endpoint=endpoint,
                    payload=payload,
                    idempotency_key=idempotency_key,
                )
        except _OperationError as exc:
            _record(
                user=user,
                idempotency_key=idempotency_key,
                op_type=op_type,
                endpoint=endpoint,
                status=PendingOperation.STATUS_FAILED,
                error=str(exc),
            )
            failed.append(
                {
                    "index": index,
                    "idempotency_key": str(raw_key) if raw_key is not None else None,
                    "error": str(exc),
                }
            )
            logger.warning(
                "sync.batch.op_failed user=%s idem=%s type=%s error=%s",
                user.pk,
                raw_key,
                op_type,
                exc,
            )
            continue
        except drf_serializers.ValidationError as exc:
            _record(
                user=user,
                idempotency_key=idempotency_key,
                op_type=op_type,
                endpoint=endpoint,
                status=PendingOperation.STATUS_FAILED,
                error=str(exc.detail),
            )
            failed.append(
                {
                    "index": index,
                    "idempotency_key": str(raw_key) if raw_key is not None else None,
                    "error": str(exc.detail),
                }
            )
            continue
        except Exception as exc:
            logger.exception(
                "sync.batch.op_crashed user=%s idem=%s type=%s",
                user.pk,
                raw_key,
                op_type,
            )
            _record(
                user=user,
                idempotency_key=idempotency_key,
                op_type=op_type,
                endpoint=endpoint,
                status=PendingOperation.STATUS_FAILED,
                error=f"Internal error: {exc.__class__.__name__}",
            )
            failed.append(
                {
                    "index": index,
                    "idempotency_key": str(raw_key) if raw_key is not None else None,
                    "error": "Internal error.",
                }
            )
            continue

        synced.append(
            {
                "index": index,
                "idempotency_key": str(idempotency_key),
                "type": op_type,
                "result": result_data,
            }
        )

    logger.info(
        "sync.batch.done user=%s synced=%d failed=%d",
        user.pk,
        len(synced),
        len(failed),
    )

    return {"synced": synced, "failed": failed}


def _record(
    *,
    user,
    idempotency_key: uuid.UUID | None,
    op_type: str | None,
    endpoint: str,
    status: str,
    result_id: int | None = None,
    error: str = "",
) -> None:
    """Upsert a PendingOperation row. Best-effort; failures are logged."""
    if idempotency_key is None:
        # Without a key we have no idempotent identity — skip the log row
        # rather than risk a partial write (the failure is in the response).
        return
    try:
        # A rejected reuse must not erase the proof that the key was applied, nor
        # touch the row of another user.
        existing = PendingOperation.objects.filter(
            idempotency_key=idempotency_key
        ).first()
        if existing is not None and (
            existing.user_id != user.pk
            or (
                existing.status == PendingOperation.STATUS_SYNCED
                and status == PendingOperation.STATUS_FAILED
            )
        ):
            return
        PendingOperation.objects.update_or_create(
            idempotency_key=idempotency_key,
            defaults={
                "user": user,
                "operation_type": op_type or "",
                "endpoint": endpoint or "",
                "status": status,
                "result_id": result_id,
                "error": error,
                "synced_at": (
                    timezone.now() if status == PendingOperation.STATUS_SYNCED else None
                ),
            },
        )
    except Exception:
        logger.exception(
            "sync.batch.log_failed user=%s idem=%s", user.pk, idempotency_key
        )
