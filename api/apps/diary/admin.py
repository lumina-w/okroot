from django.contrib import admin

from apps.diary.models import DailyHealthLog, DayLog, MealEntry


class MealEntryInline(admin.TabularInline):
    model = MealEntry
    extra = 0


@admin.register(DayLog)
class DayLogAdmin(admin.ModelAdmin):
    list_display = ["user", "date", "total_calories"]
    list_filter = ["date"]
    search_fields = ["user__email", "user__name"]
    inlines = [MealEntryInline]


@admin.register(MealEntry)
class MealEntryAdmin(admin.ModelAdmin):
    list_display = ["food_name", "meal_type", "day_log", "estimated_calories"]
    list_filter = ["meal_type"]
    search_fields = ["food_name", "notes", "day_log__user__email"]


@admin.register(DailyHealthLog)
class DailyHealthLogAdmin(admin.ModelAdmin):
    list_display = ["user", "date", "skin_status", "glucose_mg_dl", "energy_level"]
    list_filter = ["skin_status", "date"]
    search_fields = ["user__email", "notes"]
