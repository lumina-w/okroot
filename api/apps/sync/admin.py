from django.contrib import admin

from apps.sync.models import PendingOperation


@admin.register(PendingOperation)
class PendingOperationAdmin(admin.ModelAdmin):
    list_display = (
        "id",
        "user",
        "operation_type",
        "status",
        "result_id",
        "created_at",
        "synced_at",
    )
    list_filter = ("operation_type", "status")
    search_fields = ("idempotency_key", "user__email", "endpoint")
    readonly_fields = (
        "user",
        "idempotency_key",
        "operation_type",
        "endpoint",
        "status",
        "result_id",
        "error",
        "created_at",
        "synced_at",
    )
