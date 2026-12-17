from datetime import date, timedelta
from decimal import Decimal

from django.test import TestCase

from apps.diary.models import DayLog, MealEntry
from apps.diary.services import (
    create_meal_entry_for_user,
    get_meal_entries_for_user,
    get_week_summary_for_user,
)
from apps.users.models import User


def make_user(email, **kwargs):
    return User.objects.create_user(
        email=email,
        name=kwargs.pop("name", "Test"),
        password="testpass123",
        **kwargs,
    )


def add_meal(*, user, day, meal_type, food_name, **macros):
    day_log, _ = DayLog.objects.get_or_create(user=user, date=day)
    return MealEntry.objects.create(
        day_log=day_log,
        meal_type=meal_type,
        food_name=food_name,
        **macros,
    )


class CreateMealEntryTest(TestCase):
    def setUp(self):
        self.user = make_user("create@example.com")

    def test_creates_day_log_if_missing(self):
        entry = create_meal_entry_for_user(
            user=self.user,
            validated_data={
                "date": date(2026, 5, 12),
                "meal_type": "breakfast",
                "food_name": "Avena",
                "estimated_calories": 300,
            },
        )
        self.assertEqual(entry.day_log.user, self.user)
        self.assertEqual(entry.day_log.date, date(2026, 5, 12))
        self.assertEqual(entry.estimated_calories, 300)
        self.assertEqual(DayLog.objects.count(), 1)

    def test_reuses_existing_day_log(self):
        DayLog.objects.create(user=self.user, date=date(2026, 5, 12))
        create_meal_entry_for_user(
            user=self.user,
            validated_data={
                "date": date(2026, 5, 12),
                "meal_type": "lunch",
                "food_name": "Pollo",
            },
        )
        self.assertEqual(DayLog.objects.count(), 1)


class GetMealEntriesForUserTest(TestCase):
    def setUp(self):
        self.user = make_user("entries@example.com")
        self.other = make_user("other-entries@example.com")

    def test_returns_only_caller_entries(self):
        add_meal(
            user=self.user,
            day=date(2026, 5, 12),
            meal_type="breakfast",
            food_name="Mine",
        )
        add_meal(
            user=self.other,
            day=date(2026, 5, 12),
            meal_type="breakfast",
            food_name="Theirs",
        )
        qs = get_meal_entries_for_user(user=self.user)
        self.assertEqual(qs.count(), 1)
        self.assertEqual(qs.first().food_name, "Mine")


class WeekSummaryTest(TestCase):
    def setUp(self):
        self.user = make_user("week@example.com")

    def test_returns_seven_days_anchored_on_end_date(self):
        end = date(2026, 5, 12)
        summary = get_week_summary_for_user(user=self.user, end_date=end)
        self.assertEqual(len(summary["days"]), 7)
        self.assertEqual(summary["days"][0]["date"], end - timedelta(days=6))
        self.assertEqual(summary["days"][-1]["date"], end)

    def test_aggregates_macros_per_day_inside_window(self):
        end = date(2026, 5, 12)
        add_meal(
            user=self.user,
            day=end,
            meal_type="breakfast",
            food_name="A",
            estimated_calories=300,
            protein_g=Decimal("20.0"),
            carbs_g=Decimal("30.0"),
            fat_g=Decimal("10.0"),
            fiber_g=Decimal("5.0"),
        )
        add_meal(
            user=self.user,
            day=end - timedelta(days=3),
            meal_type="lunch",
            food_name="B",
            estimated_calories=500,
            protein_g=Decimal("40.0"),
        )
        summary = get_week_summary_for_user(user=self.user, end_date=end)
        last_day = summary["days"][-1]
        self.assertEqual(last_day["date"], end)
        self.assertEqual(last_day["total_calories"], 300)
        self.assertEqual(last_day["total_protein"], Decimal("20.0"))
        self.assertEqual(last_day["entries_count"], 1)

        mid_day = summary["days"][3]  # 6 days back -> 3 days back
        self.assertEqual(mid_day["date"], end - timedelta(days=3))
        self.assertEqual(mid_day["total_calories"], 500)
        self.assertEqual(mid_day["entries_count"], 1)

    def test_entries_outside_window_are_ignored(self):
        end = date(2026, 5, 12)
        # 7 days back is outside the 7-day window (start is end - 6 days).
        add_meal(
            user=self.user,
            day=end - timedelta(days=7),
            meal_type="dinner",
            food_name="Old",
            estimated_calories=999,
        )
        summary = get_week_summary_for_user(user=self.user, end_date=end)
        totals = sum(day["total_calories"] for day in summary["days"])
        self.assertEqual(totals, 0)

    def test_empty_days_return_zero_totals(self):
        end = date(2026, 5, 12)
        summary = get_week_summary_for_user(user=self.user, end_date=end)
        for day in summary["days"]:
            self.assertEqual(day["total_calories"], 0)
            self.assertEqual(day["entries_count"], 0)
