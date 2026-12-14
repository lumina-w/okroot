"""Daily activity snapshot and retention of the commercial tables (LW-STD-IPI)."""

from datetime import date, datetime, timedelta
from typing import Any
from zoneinfo import ZoneInfo

from django.conf import settings
from django.utils import timezone

from apps.commercial.models import (
    ActivityDaily,
    CommercialEvent,
    CommercialTombstone,
    InternalAccessLog,
)
from apps.commercial.selectors.activity import activity_counts

EVENT_RETENTION_DAYS = 180
TOMBSTONE_RETENTION_DAYS = 730
ACTIVITY_RETENTION_DAYS = 760
ACCESS_LOG_RETENTION_DAYS = 365


def reporting_today(now: datetime | None = None) -> date:
    now = now or timezone.now()
    return now.astimezone(ZoneInfo(settings.COMMERCIAL_REPORTING_TIMEZONE)).date()


def snapshot_day(day: date | None = None) -> ActivityDaily:
    """Upsert the counts of `day` (default: yesterday in the reporting timezone)."""
    day = day or reporting_today() - timedelta(days=1)
    row, _ = ActivityDaily.objects.update_or_create(
        date=day, defaults={**activity_counts(day), "computed_at": timezone.now()}
    )
    return row


def prune(now: datetime | None = None) -> dict[str, Any]:
    now = now or timezone.now()
    events, _ = CommercialEvent.objects.filter(
        created_at__lt=now - timedelta(days=EVENT_RETENTION_DAYS)
    ).delete()
    tombstones, _ = CommercialTombstone.objects.filter(
        erased_at__lt=now - timedelta(days=TOMBSTONE_RETENTION_DAYS)
    ).delete()
    activity, _ = ActivityDaily.objects.filter(
        date__lt=reporting_today(now) - timedelta(days=ACTIVITY_RETENTION_DAYS)
    ).delete()
    access_log, _ = InternalAccessLog.objects.filter(
        created_at__lt=now - timedelta(days=ACCESS_LOG_RETENTION_DAYS)
    ).delete()
    return {
        "events": events,
        "tombstones": tombstones,
        "activity": activity,
        "access_log": access_log,
    }
