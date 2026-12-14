"""
Offline-first batch sync.

The frontend buffers operations created while offline (scans, diary entries,
recipe favorites). Each operation carries a client-generated UUID
(`idempotency_key`). When the device comes back online it POSTs the queue
to ``/api/sync/batch/``. This module fans the operations out to the existing
per-app services (which own the idempotency check) and writes a thin audit
row in :class:`PendingOperation` for each attempt.

All idempotency logic lives in the per-app ``services.py`` files; this
module only orchestrates dispatch and logging.
"""

from __future__ import annotations

import logging
import uuid
from typing import Any

from django.http import Http404
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import serializers as drf_serializers

from apps.diary.serializers import MealEntryWriteSerializer
from apps.diary.services import create_meal_entry_for_user
from apps.recipes.services import (
    create_shopping_item_for_user,
    delete_shopping_item_for_user,
    favorite_recipe_for_user,
    get_available_recipes_for_user,
    get_shopping_item_for_user,
    update_shopping_item_for_user,
)
from apps.scanner.serializers import ScanEntryCreateSerializer
from apps.scanner.services import analyze_scan_image
from apps.sync.models import PendingOperation

logger = logging.getLogger(__name__)


class _OperationError(Exception):
    """Raised inside a handler to signal a per-op failure (not a 5xx)."""


def _coerce_uuid(value: Any) -> uuid.UUID:
    if isinstance(value, uuid.UUID):
        return value
    try:
        return uuid.UUID(str(value))
    except (ValueError, TypeError, AttributeError) as exc:
        raise _OperationError("idempotency_key must be a valid UUID.") from exc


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
    from apps.scanner.serializers import ScanEntrySerializer

    return entry.pk, ScanEntrySerializer(entry).data


def _handle_meal(*, user, payload: dict, idempotency_key: uuid.UUID):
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
    from apps.diary.serializers import MealEntrySerializer

    return entry.pk, MealEntrySerializer(entry).data


def _handle_favorite(*, user, payload: dict, idempotency_key: uuid.UUID):
    recipe_id = payload.get("recipe_id") or payload.get("recipe")
    if recipe_id is None:
        raise _OperationError("recipe_id is required.")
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
    from apps.recipes.serializers import RecipeFavoriteSerializer

    return favorite.pk, RecipeFavoriteSerializer(favorite).data


_SHOPPING_ITEM_FIELDS = {"op", "backend_id", "idempotency_key"}


def _handle_shopping(*, user, payload: dict, idempotency_key: uuid.UUID):
    """
    Shopping-list handler — unlike the create-only handlers above, it reads
    ``payload["op"]`` and dispatches create | update | delete.

    Note: ``idempotency_key`` here is the *operation*-level key (used by the
    audit log). The *item*-level idempotency_key lives in ``payload`` and is
    the stable identity used for create idempotency and lookups. Rotation is
    client-side: ``is_rotative`` / ``rotation_index`` are stored verbatim.
    """
    from apps.recipes.serializers import (
        ShoppingListItemCreateSerializer,
        ShoppingListItemSerializer,
        ShoppingListItemUpdateSerializer,
    )

    op = payload.get("op")
    if op not in {"create", "update", "delete"}:
        raise _OperationError(f"Unsupported shopping op: {op!r}.")

    backend_id = payload.get("backend_id")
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
    return deleted_id, {"deleted": True, "id": deleted_id}


_HANDLERS = {
    PendingOperation.OP_SCAN: _handle_scan,
    PendingOperation.OP_MEAL: _handle_meal,
    PendingOperation.OP_FAVORITE: _handle_favorite,
    PendingOperation.OP_SHOPPING: _handle_shopping,
}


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
            "type": "scan" | "meal" | "favorite",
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

            handler = _HANDLERS.get(op_type)
            if handler is None:
                raise _OperationError(f"Unsupported operation type: {op_type!r}.")
            if not isinstance(payload, dict):
                raise _OperationError("payload must be an object.")

            result_id, result_data = handler(
                user=user, payload=payload, idempotency_key=idempotency_key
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

        _record(
            user=user,
            idempotency_key=idempotency_key,
            op_type=op_type,
            endpoint=endpoint,
            status=PendingOperation.STATUS_SYNCED,
            result_id=result_id,
        )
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
