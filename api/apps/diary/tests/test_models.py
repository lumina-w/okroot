from datetime import date

from django.db import IntegrityError
from django.test import TestCase

from apps.diary.models import DayLog, MealEntry
from apps.users.models import User


class DiaryModelTest(TestCase):
    def setUp(self):
        self.user = User.objects.create_user(
            email="diary-model@example.com",
            name="Diary Model",
            password="testpass123",
        )

    def _make_log(self, d=date(2026, 5, 1)):
        return DayLog.objects.create(user=self.user, date=d)

    def test_day_log_is_unique_per_user_and_date(self):
        self._make_log()
        with self.assertRaises(IntegrityError):
            self._make_log()

    def test_total_calories_sums_entries(self):
        log = self._make_log()
        MealEntry.objects.create(
            day_log=log, meal_type="breakfast", food_name="Eggs", estimated_calories=200
        )
        MealEntry.objects.create(
            day_log=log, meal_type="lunch", food_name="Rice", estimated_calories=350
        )
        self.assertEqual(log.total_calories, 550)

    def test_total_protein_sums_entries(self):
        log = self._make_log()
        MealEntry.objects.create(
            day_log=log, meal_type="breakfast", food_name="Eggs", protein_g="12.5"
        )
        MealEntry.objects.create(
            day_log=log, meal_type="lunch", food_name="Chicken", protein_g="30.0"
        )
        self.assertAlmostEqual(float(log.total_protein), 42.5, places=1)

    def test_null_macros_return_zero_totals(self):
        log = self._make_log()
        MealEntry.objects.create(day_log=log, meal_type="snack", food_name="Water")
        self.assertEqual(log.total_calories, 0)
        self.assertEqual(log.total_protein, 0)
        self.assertEqual(log.total_carbs, 0)
        self.assertEqual(log.total_fat, 0)
        self.assertEqual(log.total_fiber, 0)

    def test_meal_entry_creation(self):
        log = self._make_log()
        entry = MealEntry.objects.create(
            day_log=log,
            meal_type=MealEntry.MEAL_BREAKFAST,
            food_name="Oatmeal",
            estimated_calories=320,
            protein_g="12.5",
            carbs_g="45.0",
            fat_g="8.0",
            fiber_g="6.0",
            notes="Gluten-free oats",
        )
        self.assertEqual(entry.day_log, log)
        self.assertEqual(entry.food_name, "Oatmeal")
        self.assertEqual(entry.meal_type, MealEntry.MEAL_BREAKFAST)
