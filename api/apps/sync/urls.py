from django.urls import path

from apps.sync import views

urlpatterns = [
    path("batch/", views.BatchSyncView.as_view(), name="sync-batch"),
]
