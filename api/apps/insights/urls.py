from django.urls import path

from apps.insights.views import (
    GlycemicView,
    ShoppingListView,
    StreakView,
    WaterLogView,
    WeeklySummaryView,
)

urlpatterns = [
    path("weekly/", WeeklySummaryView.as_view(), name="insights-weekly"),
    path("streak/", StreakView.as_view(), name="insights-streak"),
    path("glycemic/", GlycemicView.as_view(), name="insights-glycemic"),
    path("water/", WaterLogView.as_view(), name="insights-water"),
    path("shopping-list/", ShoppingListView.as_view(), name="insights-shopping-list"),
]
