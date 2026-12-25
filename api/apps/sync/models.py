from django.conf import settings
from django.db import models


class PendingOperation(models.Model):
    """
    Ledger of every operation processed via /api/sync/batch/.

    A ``synced`` row also marks its idempotency key as applied: a replay reads
    the entity back through ``result_id`` instead of running the operation
    again.

    The payload itself is NOT stored here — the client keeps it locally until
    the operation is acknowledged. This row is a thin audit trail: which
    operation type, which idempotency key, the affected entity id (if any),
    success / failure, and timestamps.
    """

    OP_SCAN = "scan"
    OP_MEAL = "meal"
    OP_FAVORITE = "favorite"
    OP_SHOPPING = "shopping"
    OP_HEALTH = "health"
    OP_MARKET = "market"

    OP_CHOICES = [
        (OP_SCAN, "Scan"),
        (OP_MEAL, "Meal entry"),
        (OP_FAVORITE, "Recipe favorite"),
        (OP_SHOPPING, "Shopping list item"),
        (OP_HEALTH, "Daily health log"),
        (OP_MARKET, "Market item"),
    ]

    STATUS_SYNCED = "synced"
    STATUS_FAILED = "failed"

    STATUS_CHOICES = [
        (STATUS_SYNCED, "Synced"),
        (STATUS_FAILED, "Failed"),
    ]

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="pending_operations",
    )
    idempotency_key = models.UUIDField(unique=True)
    operation_type = models.CharField(max_length=16, choices=OP_CHOICES)
    endpoint = models.CharField(max_length=255)
    status = models.CharField(max_length=16, choices=STATUS_CHOICES)
    result_id = models.PositiveIntegerField(null=True, blank=True)
    error = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    synced_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at"]
        verbose_name = "Pending operation"
        verbose_name_plural = "Pending operations"

    def __str__(self):
        return f"{self.operation_type} {self.idempotency_key} → {self.status}"
