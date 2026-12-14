"""Daily activity counts for `/activity/daily` (LW-STD-IPI).

Qualifying actions: a label scan, a diary meal logged on the day, a daily
health log written, or a water log for the day. Signing in alone does not
count (OKroot never writes `last_login`), nor opening the weekly market, which
can be generated on a read. Only counts leave this module; the user ids it
collects are OKroot's own and never returned.

Diary and water rows carry the user's calendar date, not an instant, so they
count on that date; scans and health logs count at their instant, cut at the
reporting timezone.
"""

from datetime import date, datetime, time, timedelta
from typing import Any
from zoneinfo import ZoneInfo

from django.conf import settings
from django.contrib.auth import get_user_model
from django.db.models import Q

from apps.diary.models import DailyHealthLog, MealEntry
from apps.insights.models import WaterLog
from apps.market.models import WeeklyMarket
from apps.scanner.models import ScanEntry


def day_start(day: date) -> datetime:
    """Start of `day` in the reporting timezone, as an aware instant."""
    return datetime.combine(
        day, time.min, tzinfo=ZoneInfo(settings.COMMERCIAL_REPORTING_TIMEZONE)
    )


def _window(day: date, days: int) -> tuple[datetime, datetime]:
    return day_start(day - timedelta(days=days - 1)), day_start(day + timedelta(days=1))


def _dates(day: date, days: int) -> tuple[date, date]:
    return day - timedelta(days=days - 1), day


def _users(queryset: Any, field: str = "user_id") -> set[Any]:
    return set(queryset.values_list(field, flat=True).distinct())


def _scans(start: datetime, end: datetime) -> Any:
    return ScanEntry.objects.filter(created_at__gte=start, created_at__lt=end)


def _meals(first: date, last: date) -> Any:
    return MealEntry.objects.filter(day_log__date__gte=first, day_log__date__lte=last)


def _health(start: datetime, end: datetime) -> Any:
    return DailyHealthLog.objects.filter(
        Q(created_at__gte=start, created_at__lt=end)
        | Q(updated_at__gte=start, updated_at__lt=end)
    )


def _water(first: date, last: date) -> Any:
    return WaterLog.objects.filter(date__gte=first, date__lte=last)


def _active(day: date, days: int) -> set[Any]:
    start, end = _window(day, days)
    first, last = _dates(day, days)
    return (
        _users(_scans(start, end))
        | _users(_meals(first, last), "day_log__user_id")
        | _users(_health(start, end))
        | _users(_water(first, last))
    )


def _features(day: date) -> list[dict[str, Any]]:
    start_30, end = _window(day, 30)
    start_1 = day_start(day)
    first_30, _ = _dates(day, 30)
    markets = WeeklyMarket.objects.all()
    return [
        {
            "key": "scanner",
            "active_accounts_30d": len(_users(_scans(start_30, end))),
            "events_1d": _scans(start_1, end).count(),
        },
        {
            "key": "diary",
            "active_accounts_30d": len(
                _users(_meals(first_30, day), "day_log__user_id")
            ),
            "events_1d": _meals(day, day).count(),
        },
        {
            "key": "health_log",
            "active_accounts_30d": len(_users(_health(start_30, end))),
            "events_1d": _health(start_1, end).count(),
        },
        {
            "key": "water",
            "active_accounts_30d": len(_users(_water(first_30, day))),
            "events_1d": _water(day, day).count(),
        },
        {
            "key": "market",
            "active_accounts_30d": len(
                _users(markets.filter(generated_at__gte=start_30, generated_at__lt=end))
            ),
            "events_1d": markets.filter(
                generated_at__gte=start_1, generated_at__lt=end
            ).count(),
        },
    ]


def activity_counts(day: date) -> dict[str, Any]:
    """Counts of `day` in the reporting timezone, ready for `ActivityDaily`."""
    start, end = day_start(day), day_start(day + timedelta(days=1))
    users = get_user_model().objects.all()
    active_30 = len(_active(day, 30))
    return {
        "registered_users": users.filter(date_joined__lt=end)
        .filter(
            Q(deletion_requested_at__isnull=True) | Q(deletion_requested_at__gte=end)
        )
        .count(),
        "new_users": users.filter(date_joined__gte=start, date_joined__lt=end).count(),
        "active_users_1d": len(_active(day, 1)),
        "active_users_7d": len(_active(day, 7)),
        "active_users_30d": active_30,
        "active_accounts_30d": active_30,
        "features": _features(day),
    }
