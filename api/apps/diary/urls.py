from django.urls import path

from apps.diary import views

urlpatterns = [
    path(
        "health/week/", views.DailyHealthLogWeekView.as_view(), name="diary-health-week"
    ),
    path("health/", views.DailyHealthLogView.as_view(), name="diary-health"),
    path("", views.DayLogView.as_view(), name="diary-day-log"),
    path("day/", views.DayLogView.as_view(), name="diary-day"),
    path("entries/", views.MealEntryCreateView.as_view(), name="diary-entry-create"),
    path(
        "entries/<int:pk>/",
        views.MealEntryDetailView.as_view(),
        name="diary-entry-detail",
    ),
    path("week/", views.WeekSummaryView.as_view(), name="diary-week"),
]
