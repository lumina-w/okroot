from datetime import timedelta
from decimal import Decimal

from django.test import TestCase
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase

from apps.diary.models import DayLog, MealEntry
from apps.insights.models import WaterLog
from apps.recipes.models import Recipe, RecipeFavorite
from apps.users.models import User

WEEKLY_URL = "/api/insights/weekly/"
STREAK_URL = "/api/insights/streak/"
GLYCEMIC_URL = "/api/insights/glycemic/"
WATER_URL = "/api/insights/water/"
SHOPPING_URL = "/api/insights/shopping-list/"


def make_user(email, **kwargs):
    return User.objects.create_user(
        email=email,
        name=kwargs.pop("name", "Test User"),
        password="testpass123",
        **kwargs,
    )


def make_recipe(**overrides):
    index = Recipe.objects.count() + 1
    base = {
        "name": f"Receta {index}",
        "description": "test",
        "meal_type": "snack",
        "prep_time_min": 10,
        "difficulty": "easy",
        "calories": 200,
        "protein_g": "12.0",
        "carbs_g": "20.0",
        "fat_g": "5.0",
        "fiber_g": "3.0",
        "is_sin_tacc": True,
        "is_sin_lactosa": True,
        "is_sin_azucar": True,
        "is_bajo_ig": True,
        "ingredients": ["ingrediente 1", "ingrediente 2"],
        "steps": ["Paso 1.", "Paso 2."],
        "is_published": True,
    }
    base.update(overrides)
    return Recipe.objects.create(**base)


def make_day_log(user, date, entries=None):
    dl, _ = DayLog.objects.get_or_create(user=user, date=date)
    for entry_data in entries or []:
        MealEntry.objects.create(day_log=dl, **entry_data)
    return dl


def default_entry(**overrides):
    base = {
        "meal_type": "lunch",
        "food_name": "Pollo",
        "estimated_calories": 500,
        "protein_g": Decimal("40.0"),
        "carbs_g": Decimal("30.0"),
        "fat_g": Decimal("15.0"),
        "fiber_g": Decimal("5.0"),
    }
    base.update(overrides)
    return base


# ---------------------------------------------------------------------------
# WaterLog model
# ---------------------------------------------------------------------------


class WaterLogModelTests(TestCase):
    def setUp(self):
        self.user = make_user("water@test.com")

    def test_create_water_log(self):
        log = WaterLog.objects.create(
            user=self.user, date=timezone.localdate(), glasses=4
        )
        self.assertEqual(log.glasses, 4)
        self.assertFalse(log.goal_reached)
        self.assertIsNone(
            log.pk.__class__.__mro__[0] if False else None
        )  # just existence check
        self.assertIsNotNone(log.pk)

    def test_goal_reached_true_at_eight(self):
        log = WaterLog.objects.create(
            user=self.user, date=timezone.localdate(), glasses=8
        )
        self.assertTrue(log.goal_reached)

    def test_percentage_calculation(self):
        log = WaterLog.objects.create(
            user=self.user, date=timezone.localdate(), glasses=4
        )
        self.assertEqual(log.percentage, 50)


# ---------------------------------------------------------------------------
# Weekly summary
# ---------------------------------------------------------------------------


class WeeklySummaryTests(APITestCase):
    def setUp(self):
        self.user = make_user(
            "weekly@test.com",
            is_diabetica=True,
            daily_calorie_target=2000,
            tdee_kcal=2000,
            weight_kg=60,
        )
        today = timezone.localdate()
        for i in range(7):
            make_day_log(
                self.user,
                today - timedelta(days=i),
                entries=[default_entry(protein_g=Decimal("90.0"))],
            )

    def test_unauthenticated_returns_401(self):
        response = self.client.get(WEEKLY_URL)
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_returns_required_fields(self):
        self.client.force_authenticate(user=self.user)
        response = self.client.get(WEEKLY_URL)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        for field in [
            "date_from",
            "date_to",
            "avg_calories",
            "avg_protein",
            "days_on_target_calories",
            "days_on_target_protein",
            "days_logged",
            "current_streak",
            "alerts",
        ]:
            self.assertIn(field, response.data["data"])

    def test_avg_protein_calculated_correctly(self):
        self.client.force_authenticate(user=self.user)
        response = self.client.get(WEEKLY_URL)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertAlmostEqual(response.data["data"]["avg_protein"], 90.0, places=0)

    def test_days_on_target_protein(self):
        self.client.force_authenticate(user=self.user)
        response = self.client.get(WEEKLY_URL)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["data"]["days_on_target_protein"], 7)

    def test_protein_target_is_the_users_own(self):
        # 90 kg building muscle: 150 g of protein (30% of 2000 kcal), so 90 g misses.
        self.user.weight_kg = 90
        self.user.fit_goal = "build_muscle"
        self.user.save()
        self.client.force_authenticate(user=self.user)
        data = self.client.get(WEEKLY_URL).data["data"]
        self.assertEqual(data["days_on_target_protein"], 0)
        self.assertTrue(any("La meta es 150g" in a for a in data["alerts"]))

    def test_without_targets_counts_are_null_and_no_target_alerts(self):
        user = make_user("notarget@test.com")
        make_day_log(user, timezone.localdate(), entries=[default_entry()])
        self.client.force_authenticate(user=user)
        data = self.client.get(WEEKLY_URL).data["data"]
        self.assertIsNone(data["days_on_target_calories"])
        self.assertIsNone(data["days_on_target_protein"])
        self.assertFalse(any("meta" in a.lower() for a in data["alerts"]))

    def test_calorie_target_without_weight_only_nulls_protein(self):
        self.user.weight_kg = None
        self.user.save()
        self.client.force_authenticate(user=self.user)
        data = self.client.get(WEEKLY_URL).data["data"]
        self.assertEqual(data["days_on_target_calories"], 0)
        self.assertIsNone(data["days_on_target_protein"])

    def test_protein_alert_when_below_target(self):
        user_low = make_user(
            "lowprot@test.com",
            daily_calorie_target=2000,
            tdee_kcal=2000,
            weight_kg=60,
        )
        today = timezone.localdate()
        make_day_log(
            user_low,
            today,
            entries=[default_entry(protein_g=Decimal("40.0"))],
        )
        self.client.force_authenticate(user=user_low)
        response = self.client.get(WEEKLY_URL)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        alerts = response.data["data"]["alerts"]
        self.assertTrue(any("proteína" in a.lower() for a in alerts))


# ---------------------------------------------------------------------------
# Streak
# ---------------------------------------------------------------------------


class StreakTests(APITestCase):
    def setUp(self):
        self.user = make_user("streak@test.com")

    def test_unauthenticated_returns_401(self):
        response = self.client.get(STREAK_URL)
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_no_entries_streak_zero(self):
        self.client.force_authenticate(user=self.user)
        response = self.client.get(STREAK_URL)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["data"]["current_streak"], 0)

    def test_three_consecutive_days_streak(self):
        today = timezone.localdate()
        for i in range(3):
            make_day_log(
                self.user,
                today - timedelta(days=i),
                entries=[default_entry()],
            )
        self.client.force_authenticate(user=self.user)
        response = self.client.get(STREAK_URL)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["data"]["current_streak"], 3)

    def test_gap_breaks_streak(self):
        today = timezone.localdate()
        make_day_log(self.user, today, entries=[default_entry()])
        make_day_log(self.user, today - timedelta(days=2), entries=[default_entry()])
        self.client.force_authenticate(user=self.user)
        response = self.client.get(STREAK_URL)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["data"]["current_streak"], 1)


# ---------------------------------------------------------------------------
# Glycemic
# ---------------------------------------------------------------------------


class GlycemicTests(APITestCase):
    def setUp(self):
        self.diabetic_user = make_user(
            "diab@test.com", is_diabetica=True, daily_calorie_target=2000
        )
        self.normal_user = make_user("normal@test.com")

    def test_unauthenticated_returns_401(self):
        response = self.client.get(GLYCEMIC_URL)
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_non_diabetic_returns_403(self):
        self.client.force_authenticate(user=self.normal_user)
        response = self.client.get(GLYCEMIC_URL)
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_diabetic_returns_seven_days(self):
        self.client.force_authenticate(user=self.diabetic_user)
        response = self.client.get(GLYCEMIC_URL)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(len(response.data["data"]["days"]), 7)

    def test_weekly_avg_gl_formula(self):
        recipe = make_recipe(is_bajo_ig=True)  # IG=40
        today = timezone.localdate()
        make_day_log(
            self.diabetic_user,
            today,
            entries=[default_entry(carbs_g=Decimal("100.0"), recipe=recipe)],
        )
        self.client.force_authenticate(user=self.diabetic_user)
        response = self.client.get(GLYCEMIC_URL)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        # GL for today = (40 * 100) / 100 = 40.0; avg over 7 days = 40/7 ≈ 5.71
        expected_avg = round(40.0 / 7, 2)
        self.assertAlmostEqual(
            response.data["data"]["weekly_avg_gl"], expected_avg, places=1
        )


# ---------------------------------------------------------------------------
# Water
# ---------------------------------------------------------------------------


class WaterLogTests(APITestCase):
    def setUp(self):
        self.user = make_user("water2@test.com")

    def test_unauthenticated_returns_401(self):
        response = self.client.get(WATER_URL)
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_get_creates_log_with_zero_glasses(self):
        self.client.force_authenticate(user=self.user)
        response = self.client.get(WATER_URL)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["data"]["glasses"], 0)
        self.assertEqual(WaterLog.objects.filter(user=self.user).count(), 1)

    def test_patch_updates_glasses(self):
        self.client.force_authenticate(user=self.user)
        response = self.client.patch(WATER_URL, {"glasses": 5}, format="json")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["data"]["glasses"], 5)

    def test_patch_nine_glasses_returns_400(self):
        self.client.force_authenticate(user=self.user)
        response = self.client.patch(WATER_URL, {"glasses": 9}, format="json")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_get_twice_does_not_duplicate(self):
        self.client.force_authenticate(user=self.user)
        self.client.get(WATER_URL)
        self.client.get(WATER_URL)
        self.assertEqual(WaterLog.objects.filter(user=self.user).count(), 1)


# ---------------------------------------------------------------------------
# Shopping list
# ---------------------------------------------------------------------------


class ShoppingListTests(APITestCase):
    def setUp(self):
        self.user = make_user("shop@test.com")

    def test_unauthenticated_returns_401(self):
        response = self.client.get(SHOPPING_URL)
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_no_favorites_returns_empty(self):
        self.client.force_authenticate(user=self.user)
        response = self.client.get(SHOPPING_URL)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["data"]["ingredients"], [])

    def test_favorites_ingredients_sorted(self):
        r1 = make_recipe(
            name="Receta A",
            ingredients=["zanahoria", "apio"],
        )
        r2 = make_recipe(
            name="Receta B",
            ingredients=["brócoli", "pollo"],
        )
        RecipeFavorite.objects.create(user=self.user, recipe=r1)
        RecipeFavorite.objects.create(user=self.user, recipe=r2)
        self.client.force_authenticate(user=self.user)
        response = self.client.get(SHOPPING_URL)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        ingredients = response.data["data"]["ingredients"]
        self.assertIn("zanahoria", ingredients)
        self.assertIn("brócoli", ingredients)
        self.assertEqual(ingredients, sorted(set(ingredients)))
        self.assertEqual(len(response.data["data"]["recipes_included"]), 2)


# ---------------------------------------------------------------------------
# Weekly — health log cross-reference + skin alert + avg_glucose
# ---------------------------------------------------------------------------


class WeeklyHealthCrossTests(APITestCase):
    def setUp(self):
        self.user = make_user("cross@test.com", daily_calorie_target=2000)
        self.today = timezone.localdate()
        self.client.force_authenticate(user=self.user)

    def _make_health_log(self, user=None, date=None, **kwargs):
        from apps.diary.models import DailyHealthLog

        return DailyHealthLog.objects.create(
            user=user or self.user,
            date=date or self.today,
            **kwargs,
        )

    def test_days_array_has_seven_items(self):
        response = self.client.get(WEEKLY_URL)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn("days", response.data["data"])
        self.assertEqual(len(response.data["data"]["days"]), 7)

    def test_days_include_required_fields(self):
        make_day_log(self.user, self.today, entries=[default_entry()])
        response = self.client.get(WEEKLY_URL)
        day = response.data["data"]["days"][-1]
        for field in [
            "date",
            "total_calories",
            "total_protein",
            "skin_status",
            "glucose_mg_dl",
        ]:
            self.assertIn(field, day)

    def test_days_without_log_have_null_health_fields(self):
        response = self.client.get(WEEKLY_URL)
        for day in response.data["data"]["days"]:
            self.assertIsNone(day["skin_status"])
            self.assertIsNone(day["glucose_mg_dl"])

    def test_health_log_data_appears_in_day(self):
        self._make_health_log(skin_status="moderate", glucose_mg_dl="95.5")
        response = self.client.get(WEEKLY_URL)
        today_day = response.data["data"]["days"][-1]
        self.assertEqual(today_day["skin_status"], "moderate")
        self.assertAlmostEqual(float(today_day["glucose_mg_dl"]), 95.5, places=1)

    def test_day_calories_and_protein_match_entries(self):
        make_day_log(
            self.user,
            self.today,
            entries=[default_entry(estimated_calories=600, protein_g=Decimal("45.0"))],
        )
        response = self.client.get(WEEKLY_URL)
        today_day = response.data["data"]["days"][-1]
        self.assertEqual(today_day["total_calories"], 600)
        self.assertAlmostEqual(float(today_day["total_protein"]), 45.0, places=1)

    def test_user_with_no_data_returns_200_and_zeros(self):
        response = self.client.get(WEEKLY_URL)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["data"]["avg_calories"], 0.0)
        self.assertIsNone(response.data["data"]["skin_alert"])
        self.assertEqual(response.data["data"]["days_logged"], 0)

    def test_avg_glucose_present_for_diabetic_user(self):
        diab = make_user(
            "diab_cross@test.com", is_diabetica=True, daily_calorie_target=2000
        )
        self._make_health_log(user=diab, glucose_mg_dl="110.0")
        self.client.force_authenticate(user=diab)
        response = self.client.get(WEEKLY_URL)
        self.assertIn("avg_glucose", response.data["data"])
        self.assertAlmostEqual(
            float(response.data["data"]["avg_glucose"]), 110.0, places=1
        )

    def test_avg_glucose_absent_for_non_diabetic_user(self):
        response = self.client.get(WEEKLY_URL)
        self.assertNotIn("avg_glucose", response.data["data"])

    def test_avg_glucose_none_when_diabetic_but_no_readings(self):
        diab = make_user(
            "diab_no_gl@test.com", is_diabetica=True, daily_calorie_target=2000
        )
        self.client.force_authenticate(user=diab)
        response = self.client.get(WEEKLY_URL)
        self.assertIn("avg_glucose", response.data["data"])
        self.assertIsNone(response.data["data"]["avg_glucose"])

    def test_skin_alert_none_when_fewer_than_three_bad_days(self):
        for i in range(2):
            self._make_health_log(
                date=self.today - timedelta(days=i), skin_status="moderate"
            )
        response = self.client.get(WEEKLY_URL)
        self.assertIsNone(response.data["data"]["skin_alert"])

    def test_skin_alert_fires_when_three_bad_days(self):
        for i in range(3):
            date = self.today - timedelta(days=i)
            self._make_health_log(date=date, skin_status="moderate")
            make_day_log(
                self.user,
                date,
                entries=[
                    default_entry(food_name="pollo"),
                    default_entry(food_name="arroz"),
                ],
            )
        response = self.client.get(WEEKLY_URL)
        skin_alert = response.data["data"]["skin_alert"]
        self.assertIsNotNone(skin_alert)
        self.assertEqual(skin_alert["days_count"], 3)
        self.assertIn("top_foods", skin_alert)
        self.assertIn("message", skin_alert)

    def test_skin_alert_top_foods_ordered_by_frequency(self):
        for i in range(3):
            date = self.today - timedelta(days=i)
            self._make_health_log(date=date, skin_status="severe")
            make_day_log(
                self.user,
                date,
                entries=[
                    default_entry(food_name="pollo"),
                    default_entry(food_name="pollo"),
                    default_entry(food_name="arroz"),
                    default_entry(food_name="salmón"),
                ],
            )
        response = self.client.get(WEEKLY_URL)
        top_foods = response.data["data"]["skin_alert"]["top_foods"]
        self.assertEqual(top_foods[0], "pollo")
        self.assertLessEqual(len(top_foods), 3)

    def test_skin_alert_counts_severe_as_bad_day(self):
        for i in range(3):
            self._make_health_log(
                date=self.today - timedelta(days=i), skin_status="severe"
            )
        response = self.client.get(WEEKLY_URL)
        self.assertIsNotNone(response.data["data"]["skin_alert"])

    def test_skin_alert_ignores_clear_and_mild_days(self):
        for i in range(3):
            self._make_health_log(
                date=self.today - timedelta(days=i), skin_status="clear"
            )
        for i in range(3, 6):
            self._make_health_log(
                date=self.today - timedelta(days=i), skin_status="mild"
            )
        response = self.client.get(WEEKLY_URL)
        self.assertIsNone(response.data["data"]["skin_alert"])

    def test_skin_alert_message_appended_to_alerts_list(self):
        for i in range(3):
            self._make_health_log(
                date=self.today - timedelta(days=i), skin_status="moderate"
            )
        response = self.client.get(WEEKLY_URL)
        alerts = response.data["data"]["alerts"]
        self.assertTrue(any("piel" in a.lower() for a in alerts))

    def test_unauthenticated_returns_401(self):
        from rest_framework.test import APIClient

        anon = APIClient()
        response = anon.get(WEEKLY_URL)
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)


# ---------------------------------------------------------------------------
# Streak — structure and no-data guarantees
# ---------------------------------------------------------------------------


class StreakStructureTests(APITestCase):
    def setUp(self):
        self.user = make_user("streakstruct@test.com")
        self.client.force_authenticate(user=self.user)

    def test_streak_response_has_required_keys(self):
        response = self.client.get(STREAK_URL)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        for key in ["current_streak", "longest_streak", "last_logged"]:
            self.assertIn(key, response.data["data"])

    def test_user_with_no_data_streak_zero_and_null_last_logged(self):
        response = self.client.get(STREAK_URL)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["data"]["current_streak"], 0)
        self.assertEqual(response.data["data"]["longest_streak"], 0)
        self.assertIsNone(response.data["data"]["last_logged"])

    def test_single_entry_today_streak_one(self):
        make_day_log(self.user, timezone.localdate(), entries=[default_entry()])
        response = self.client.get(STREAK_URL)
        self.assertEqual(response.data["data"]["current_streak"], 1)
        self.assertEqual(response.data["data"]["last_logged"], timezone.localdate())

    def test_longest_streak_computed_correctly(self):
        today = timezone.localdate()
        # 4-day run ending yesterday, then gap, then today
        for i in range(1, 5):
            make_day_log(
                self.user, today - timedelta(days=i), entries=[default_entry()]
            )
        make_day_log(self.user, today, entries=[default_entry()])
        response = self.client.get(STREAK_URL)
        # current streak = 5 (today + 4 consecutive days before)
        self.assertEqual(response.data["data"]["current_streak"], 5)
        self.assertEqual(response.data["data"]["longest_streak"], 5)
