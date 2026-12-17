from django.contrib import admin

from apps.insights.models import WaterLog


@admin.register(WaterLog)
class WaterLogAdmin(admin.ModelAdmin):
    list_display = ["user", "date", "glasses", "goal_reached"]
    list_filter = ["date"]
    search_fields = ["user__email"]
