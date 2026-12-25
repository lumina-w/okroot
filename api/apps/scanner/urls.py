from django.urls import path

from apps.scanner import views

urlpatterns = [
    path("analyze/", views.ScanAnalyzeView.as_view(), name="scanner-analyze"),
    path("history/", views.ScanHistoryView.as_view(), name="scanner-history"),
    path("avoid/", views.AvoidFoodsView.as_view(), name="scanner-avoid"),
    path(
        "history/<int:pk>/",
        views.ScanEntryDetailView.as_view(),
        name="scanner-history-detail",
    ),
]
