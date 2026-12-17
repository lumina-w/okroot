from datetime import date
from decimal import Decimal

from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase

from apps.diary.models import DayLog, MealEntry
from apps.users.models import User

DAY_URL = "/api/diary/day/"


def make_user(email, **kwargs):
    return User.objects.create_user(
        email=email,
        name=kwargs.pop("name", "Test User"),
        password="testpass123",
        **kwargs,
    )


class DayPostTests(APITestCase):
    """#9 — POST /api/diary/day/ creates a MealEntry and returns the day log."""

    def setUp(self):
        self.user = make_user("daypost@test.com")
        self.client.force_authenticate(user=self.user)

    def test_unauthenticated_returns_401(self):
        self.client.force_authenticate(user=None)
        response = self.client.post(
            DAY_URL, {"meal_type": "breakfast", "food_name": "Eggs"}
        )
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_post_creates_meal_entry_returns_201(self):
        response = self.client.post(
            DAY_URL,
            {
                "date": "2026-05-01",
                "meal_type": "breakfast",
                "food_name": "Avena",
                "quantity": 100,
                "unit": "g",
            },
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(MealEntry.objects.count(), 1)
        data = response.data["data"]
        self.assertEqual(data["meal_entry"]["food_name"], "Avena")
        self.assertEqual(Decimal(str(data["meal_entry"]["quantity"])), Decimal("100"))
        self.assertEqual(data["meal_entry"]["unit"], "g")
        # Day log returned and reflects the new entry.
        self.assertEqual(data["day_log"]["date"], "2026-05-01")
        self.assertEqual(len(data["day_log"]["entries"]), 1)

    def test_quantity_and_unit_persisted(self):
        self.client.post(
            DAY_URL,
            {
                "meal_type": "lunch",
                "food_name": "Arroz",
                "quantity": "150.5",
                "unit": "g",
            },
            format="json",
        )
        entry = MealEntry.objects.get()
        self.assertEqual(entry.quantity, Decimal("150.5"))
        self.assertEqual(entry.unit, "g")

    def test_post_without_date_uses_today(self):
        response = self.client.post(
            DAY_URL, {"meal_type": "snack", "food_name": "Manzana"}, format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertTrue(
            DayLog.objects.filter(user=self.user, date=timezone.localdate()).exists()
        )

    def test_post_date_via_query_param(self):
        response = self.client.post(
            f"{DAY_URL}?date=2026-03-10",
            {"meal_type": "dinner", "food_name": "Pasta"},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data["data"]["day_log"]["date"], "2026-03-10")

    def test_day_log_totals_update_across_entries(self):
        self.client.post(
            DAY_URL,
            {
                "date": "2026-05-05",
                "meal_type": "breakfast",
                "food_name": "Huevos",
                "estimated_calories": 200,
            },
            format="json",
        )
        response = self.client.post(
            DAY_URL,
            {
                "date": "2026-05-05",
                "meal_type": "lunch",
                "food_name": "Pollo",
                "estimated_calories": 400,
            },
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        day_log = response.data["data"]["day_log"]
        self.assertEqual(len(day_log["entries"]), 2)
        self.assertEqual(day_log["total_calories"], 600)
        self.assertEqual(MealEntry.objects.count(), 2)

    def test_missing_food_name_returns_400(self):
        response = self.client.post(DAY_URL, {"meal_type": "lunch"}, format="json")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_invalid_meal_type_returns_400(self):
        response = self.client.post(
            DAY_URL,
            {"meal_type": "brunch", "food_name": "X"},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_invalid_date_returns_400(self):
        response = self.client.post(
            f"{DAY_URL}?date=not-a-date",
            {"meal_type": "lunch", "food_name": "X"},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)


class DayPostPermissionTests(APITestCase):
    def setUp(self):
        self.user = make_user("owner@test.com")
        self.other = make_user("intruder@test.com")

    def test_entry_created_under_requesting_user_only(self):
        self.client.force_authenticate(user=self.user)
        self.client.post(
            DAY_URL,
            {"date": "2026-05-01", "meal_type": "lunch", "food_name": "Mío"},
            format="json",
        )
        # Other user requests the same date — must not see the first user's entry.
        self.client.force_authenticate(user=self.other)
        response = self.client.get(DAY_URL, {"date": "2026-05-01"})
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["data"]["entries"], [])
        # Entry belongs to the owner's day log.
        entry = MealEntry.objects.get(food_name="Mío")
        self.assertEqual(entry.day_log.user, self.user)
        self.assertTrue(
            DayLog.objects.filter(user=self.user, date=date(2026, 5, 1)).exists()
        )
