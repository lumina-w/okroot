from datetime import UTC, date, datetime, timedelta
from unittest.mock import patch

from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase

from apps.diary.models import DailyHealthLog, DayLog, MealEntry
from apps.recipes.models import Recipe
from apps.users.models import User

ENTRIES_URL = "/api/diary/entries/"
DAYLOG_URL = "/api/diary/"
DAY_URL = "/api/diary/day/"
WEEK_URL = "/api/diary/week/"


def make_user(email, **kwargs):
    return User.objects.create_user(
        email=email,
        name=kwargs.pop("name", "Test User"),
        password="testpass123",
        **kwargs,
    )


def make_log(user, d=None):
    return DayLog.objects.create(user=user, date=d or date(2026, 5, 1))


def make_entry(day_log, **kwargs):
    return MealEntry.objects.create(
        day_log=day_log,
        meal_type=kwargs.get("meal_type", MealEntry.MEAL_SNACK),
        food_name=kwargs.get("food_name", "Apple"),
        estimated_calories=kwargs.get("estimated_calories", None),
        protein_g=kwargs.get("protein_g", None),
        carbs_g=kwargs.get("carbs_g", None),
        fat_g=kwargs.get("fat_g", None),
        fiber_g=kwargs.get("fiber_g", None),
    )


def entry_url(pk):
    return f"/api/diary/entries/{pk}/"


class DayLogViewTests(APITestCase):
    def setUp(self):
        self.user = make_user("daylog@test.com")

    def test_unauthenticated_returns_401(self):
        response = self.client.get(DAYLOG_URL)
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_no_date_param_returns_today(self):
        self.client.force_authenticate(user=self.user)
        response = self.client.get(DAYLOG_URL)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["data"]["date"], str(timezone.localdate()))

    def test_date_param_returns_specific_day(self):
        self.client.force_authenticate(user=self.user)
        response = self.client.get(DAYLOG_URL, {"date": "2024-01-15"})
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["data"]["date"], "2024-01-15")

    def test_missing_day_log_created_empty(self):
        self.client.force_authenticate(user=self.user)
        response = self.client.get(DAYLOG_URL, {"date": "2026-05-01"})
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["data"]["date"], "2026-05-01")
        self.assertEqual(response.data["data"]["entries"], [])
        self.assertEqual(response.data["data"]["total_calories"], 0)
        self.assertTrue(
            DayLog.objects.filter(user=self.user, date=date(2026, 5, 1)).exists()
        )

    def test_invalid_date_returns_400(self):
        self.client.force_authenticate(user=self.user)
        response = self.client.get(DAYLOG_URL, {"date": "not-a-date"})
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)


class DayRouteTests(APITestCase):
    """Bug #1: GET /api/diary/day/?date=X must resolve (was 404)."""

    def setUp(self):
        self.user = make_user("dayroute@test.com")

    def test_unauthenticated_returns_401(self):
        response = self.client.get(DAY_URL)
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_get_with_entries_returns_nested_meals(self):
        log = make_log(self.user, d=date(2026, 5, 1))
        make_entry(log, food_name="Oats", meal_type="breakfast", estimated_calories=300)
        self.client.force_authenticate(user=self.user)
        response = self.client.get(DAY_URL, {"date": "2026-05-01"})
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["data"]["date"], "2026-05-01")
        self.assertEqual(len(response.data["data"]["entries"]), 1)
        self.assertEqual(response.data["data"]["entries"][0]["food_name"], "Oats")
        self.assertEqual(response.data["data"]["total_calories"], 300)

    def test_date_without_data_returns_200_empty_not_404(self):
        self.client.force_authenticate(user=self.user)
        response = self.client.get(DAY_URL, {"date": "2026-05-02"})
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["data"]["date"], "2026-05-02")
        self.assertEqual(response.data["data"]["entries"], [])
        self.assertEqual(response.data["data"]["total_calories"], 0)

    def test_no_date_param_returns_today(self):
        self.client.force_authenticate(user=self.user)
        response = self.client.get(DAY_URL)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["data"]["date"], str(timezone.localdate()))

    def test_invalid_date_returns_400(self):
        self.client.force_authenticate(user=self.user)
        response = self.client.get(DAY_URL, {"date": "not-a-date"})
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)


class MealEntryCreateTests(APITestCase):
    def setUp(self):
        self.user = make_user("create@test.com")

    def test_unauthenticated_returns_401(self):
        response = self.client.post(
            ENTRIES_URL, {"food_name": "Test", "meal_type": "snack"}
        )
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_create_with_food_name_and_meal_type(self):
        self.client.force_authenticate(user=self.user)
        response = self.client.post(
            ENTRIES_URL,
            {"date": "2026-05-01", "meal_type": "lunch", "food_name": "Rice bowl"},
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data["message"], "Meal entry created.")
        self.assertEqual(response.data["data"]["food_name"], "Rice bowl")
        self.assertEqual(MealEntry.objects.count(), 1)

    def test_create_without_macros_returns_201(self):
        self.client.force_authenticate(user=self.user)
        response = self.client.post(
            ENTRIES_URL,
            {"meal_type": "snack", "food_name": "Apple"},
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        entry = MealEntry.objects.first()
        self.assertIsNone(entry.estimated_calories)
        self.assertIsNone(entry.protein_g)

    def test_create_with_date_in_body(self):
        self.client.force_authenticate(user=self.user)
        response = self.client.post(
            ENTRIES_URL,
            {"date": "2026-03-10", "meal_type": "dinner", "food_name": "Pasta"},
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertTrue(
            DayLog.objects.filter(user=self.user, date=date(2026, 3, 10)).exists()
        )

    def test_create_without_date_uses_today(self):
        self.client.force_authenticate(user=self.user)
        response = self.client.post(
            ENTRIES_URL,
            {"meal_type": "breakfast", "food_name": "Eggs"},
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        today = timezone.localdate()
        self.assertTrue(DayLog.objects.filter(user=self.user, date=today).exists())

    def test_create_in_the_colombian_evening_uses_the_local_day(self):
        self.client.force_authenticate(user=self.user)
        # 2026-05-18 00:30 UTC is 19:30 of the 17th in Bogota.
        now = datetime(2026, 5, 18, 0, 30, tzinfo=UTC)
        with patch("django.utils.timezone.now", return_value=now):
            response = self.client.post(
                ENTRIES_URL, {"meal_type": "dinner", "food_name": "Arepa"}
            )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(DayLog.objects.get(user=self.user).date, date(2026, 5, 17))

    def test_create_with_recipe_fk(self):
        recipe = Recipe.objects.create(
            name="Nuts Mix",
            description="Healthy snack",
            meal_type="snack",
            prep_time_min=5,
            difficulty="easy",
            calories=200,
            protein_g="10.0",
            carbs_g="15.0",
            fat_g="12.0",
            fiber_g="3.0",
            ingredients=["almonds", "cashews"],
            steps=["Mix and serve"],
        )
        self.client.force_authenticate(user=self.user)
        response = self.client.post(
            ENTRIES_URL,
            {"meal_type": "lunch", "food_name": "Veggie Bowl", "recipe": recipe.pk},
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        entry = MealEntry.objects.first()
        self.assertEqual(entry.recipe, recipe)

    def test_invalid_data_returns_400(self):
        self.client.force_authenticate(user=self.user)
        response = self.client.post(
            ENTRIES_URL,
            {
                "date": "not-a-date",
                "meal_type": "brunch",
                "food_name": " ",
                "estimated_calories": -1,
            },
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)


class MealEntryDetailTests(APITestCase):
    def setUp(self):
        self.user = make_user("detail@test.com")
        self.other = make_user("detail_other@test.com")
        log = make_log(self.user)
        self.entry = make_entry(log, food_name="Banana", meal_type="snack")

    def test_get_own_entry_returns_200(self):
        self.client.force_authenticate(user=self.user)
        response = self.client.get(entry_url(self.entry.pk))
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["data"]["id"], self.entry.pk)

    def test_get_other_users_entry_returns_403(self):
        self.client.force_authenticate(user=self.other)
        response = self.client.get(entry_url(self.entry.pk))
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_patch_partial_updates_field(self):
        self.client.force_authenticate(user=self.user)
        response = self.client.patch(
            entry_url(self.entry.pk), {"food_name": "Green apple"}
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.entry.refresh_from_db()
        self.assertEqual(self.entry.food_name, "Green apple")

    def test_patch_other_users_entry_returns_403(self):
        self.client.force_authenticate(user=self.other)
        response = self.client.patch(entry_url(self.entry.pk), {"food_name": "Hacked"})
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        self.entry.refresh_from_db()
        self.assertEqual(self.entry.food_name, "Banana")

    def test_delete_own_entry_returns_204(self):
        self.client.force_authenticate(user=self.user)
        response = self.client.delete(entry_url(self.entry.pk))
        self.assertEqual(response.status_code, status.HTTP_204_NO_CONTENT)
        self.assertFalse(MealEntry.objects.filter(pk=self.entry.pk).exists())

    def test_delete_other_users_entry_returns_403(self):
        self.client.force_authenticate(user=self.other)
        response = self.client.delete(entry_url(self.entry.pk))
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        self.assertTrue(MealEntry.objects.filter(pk=self.entry.pk).exists())


class WeekSummaryTests(APITestCase):
    def setUp(self):
        self.user = make_user("week@test.com")

    def test_unauthenticated_returns_401(self):
        response = self.client.get(WEEK_URL)
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_returns_exactly_seven_days(self):
        self.client.force_authenticate(user=self.user)
        response = self.client.get(WEEK_URL)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(len(response.data["data"]["days"]), 7)

    def test_days_without_log_show_zero_totals(self):
        self.client.force_authenticate(user=self.user)
        response = self.client.get(WEEK_URL)
        days = response.data["data"]["days"]
        for day in days:
            self.assertEqual(day["total_calories"], 0)
            self.assertEqual(day["entries_count"], 0)

    def test_days_with_entries_show_correct_totals(self):
        today = timezone.localdate()
        log = DayLog.objects.create(user=self.user, date=today - timedelta(days=2))
        make_entry(
            log,
            meal_type="lunch",
            food_name="Chicken",
            estimated_calories=430,
            protein_g="35.0",
        )
        self.client.force_authenticate(user=self.user)
        response = self.client.get(WEEK_URL)
        days = response.data["data"]["days"]
        target_str = str(today - timedelta(days=2))
        matched = next(d for d in days if d["date"] == target_str)
        self.assertEqual(matched["total_calories"], 430)
        self.assertEqual(matched["entries_count"], 1)

    def test_ordered_oldest_to_newest(self):
        self.client.force_authenticate(user=self.user)
        response = self.client.get(WEEK_URL)
        days = response.data["data"]["days"]
        dates = [d["date"] for d in days]
        self.assertEqual(dates, sorted(dates))


HEALTH_URL = "/api/diary/health/"
HEALTH_WEEK_URL = "/api/diary/health/week/"


class DailyHealthLogViewTests(APITestCase):
    def setUp(self):
        self.user = make_user("health@test.com")
        self.diabetic = make_user("healthdiab@test.com", is_diabetica=True)

    def test_unauthenticated_returns_401(self):
        response = self.client.get(HEALTH_URL)
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_get_today_creates_empty_log(self):
        self.client.force_authenticate(user=self.user)
        response = self.client.get(HEALTH_URL)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        data = response.data["data"]
        self.assertEqual(data["date"], str(timezone.localdate()))
        self.assertIsNone(data["skin_status"])
        self.assertIsNone(data["glucose_mg_dl"])
        self.assertIsNone(data["energy_level"])
        self.assertEqual(DailyHealthLog.objects.filter(user=self.user).count(), 1)

    def test_get_specific_date_via_query_param(self):
        self.client.force_authenticate(user=self.user)
        response = self.client.get(HEALTH_URL, {"date": "2024-03-15"})
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["data"]["date"], "2024-03-15")

    def test_post_creates_new_log_returns_201(self):
        self.client.force_authenticate(user=self.user)
        payload = {
            "date": "2024-06-01",
            "skin_status": "mild",
            "energy_level": 4,
            "notes": "Buen día",
        }
        response = self.client.post(HEALTH_URL, payload, format="json")
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data["data"]["skin_status"], "mild")
        self.assertEqual(response.data["data"]["energy_level"], 4)
        self.assertEqual(DailyHealthLog.objects.filter(user=self.user).count(), 1)

    def test_post_updates_existing_log_returns_200(self):
        DailyHealthLog.objects.create(user=self.user, date="2024-06-01", energy_level=2)
        self.client.force_authenticate(user=self.user)
        response = self.client.post(
            HEALTH_URL,
            {"date": "2024-06-01", "energy_level": 5},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["data"]["energy_level"], 5)
        self.assertEqual(DailyHealthLog.objects.filter(user=self.user).count(), 1)

    def test_post_invalid_energy_level_returns_400(self):
        self.client.force_authenticate(user=self.user)
        response = self.client.post(HEALTH_URL, {"energy_level": 7}, format="json")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_post_invalid_negative_glucose_returns_400(self):
        self.client.force_authenticate(user=self.user)
        response = self.client.post(
            HEALTH_URL, {"glucose_mg_dl": "-10.0"}, format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_glucose_first_in_response_for_diabetic_user(self):
        self.client.force_authenticate(user=self.diabetic)
        self.client.post(
            HEALTH_URL,
            {"glucose_mg_dl": "95.0", "energy_level": 3},
            format="json",
        )
        response = self.client.get(HEALTH_URL)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        keys = list(response.data["data"].keys())
        self.assertEqual(keys[0], "glucose_mg_dl")


class DailyHealthLogWeekViewTests(APITestCase):
    def setUp(self):
        self.user = make_user("healthweek@test.com")
        self.diabetic = make_user("healthweekdiab@test.com", is_diabetica=True)

    def test_unauthenticated_returns_401(self):
        response = self.client.get(HEALTH_WEEK_URL)
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_returns_seven_days(self):
        self.client.force_authenticate(user=self.user)
        response = self.client.get(HEALTH_WEEK_URL)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(len(response.data["data"]["days"]), 7)

    def test_missing_days_have_null_fields(self):
        self.client.force_authenticate(user=self.user)
        response = self.client.get(HEALTH_WEEK_URL)
        days = response.data["data"]["days"]
        for day in days:
            self.assertIsNone(day["skin_status"])
            self.assertIsNone(day["glucose_mg_dl"])
            self.assertIsNone(day["energy_level"])

    def test_avg_glucose_present_for_diabetic(self):
        today = timezone.localdate()
        DailyHealthLog.objects.create(
            user=self.diabetic, date=today, glucose_mg_dl="100.0"
        )
        DailyHealthLog.objects.create(
            user=self.diabetic,
            date=today - timedelta(days=1),
            glucose_mg_dl="80.0",
        )
        self.client.force_authenticate(user=self.diabetic)
        response = self.client.get(HEALTH_WEEK_URL)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn("avg_glucose", response.data["data"])
        self.assertAlmostEqual(response.data["data"]["avg_glucose"], 90.0, places=1)

    def test_avg_glucose_absent_for_non_diabetic(self):
        self.client.force_authenticate(user=self.user)
        response = self.client.get(HEALTH_WEEK_URL)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertNotIn("avg_glucose", response.data["data"])
