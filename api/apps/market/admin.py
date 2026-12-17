from django.contrib import admin

from apps.market.models import BaseFood, MarketItem, WeeklyMarket


@admin.register(BaseFood)
class BaseFoodAdmin(admin.ModelAdmin):
    list_display = (
        "name",
        "category",
        "default_unit",
        "is_sin_tacc",
        "is_sin_lactosa",
        "is_sin_azucar",
        "is_bajo_ig",
        "is_active",
    )
    list_filter = (
        "category",
        "is_sin_tacc",
        "is_sin_lactosa",
        "is_sin_azucar",
        "is_bajo_ig",
        "is_active",
    )
    search_fields = ("name",)
    ordering = ("name",)


class MarketItemInline(admin.TabularInline):
    model = MarketItem
    extra = 0
    fields = ("name", "quantity", "unit", "source", "is_purchased", "base_food")
    readonly_fields = ("source",)


@admin.register(WeeklyMarket)
class WeeklyMarketAdmin(admin.ModelAdmin):
    list_display = ("user", "week_start", "generated_at")
    list_filter = ("week_start",)
    search_fields = ("user__email",)
    date_hierarchy = "week_start"
    inlines = [MarketItemInline]


@admin.register(MarketItem)
class MarketItemAdmin(admin.ModelAdmin):
    list_display = ("name", "market", "source", "quantity", "unit", "is_purchased")
    list_filter = ("source", "is_purchased")
    search_fields = ("name", "market__user__email")
