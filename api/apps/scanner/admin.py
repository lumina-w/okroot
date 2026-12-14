from django.contrib import admin

from apps.scanner.models import ScanEntry


@admin.register(ScanEntry)
class ScanEntryAdmin(admin.ModelAdmin):
    list_display = [
        "product_name",
        "brand",
        "user",
        "verdict",
        "risk_level",
        "created_at",
    ]
    list_filter = ["verdict", "risk_level", "unreadable_reason", "created_at"]
    search_fields = ["product_name", "brand", "analysis_text", "user__email"]
    readonly_fields = ["created_at"]
