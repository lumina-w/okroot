from django.contrib import admin

from apps.payments.models import Subscription


@admin.register(Subscription)
class SubscriptionAdmin(admin.ModelAdmin):
    list_display = (
        "user",
        "plan",
        "status",
        "payment_method",
        "scans_used",
        "scans_period_start",
        "current_period_end",
        "cancel_at_period_end",
        "updated_at",
    )
    list_filter = ("plan", "status", "payment_method", "cancel_at_period_end")
    search_fields = ("user__email", "external_subscription_id")
    readonly_fields = ("created_at", "updated_at")
    raw_id_fields = ("user",)
