from datetime import UTC, date, datetime, timedelta
from unittest.mock import patch

from django.utils import timezone
from rest_framework.test import APITestCase

from apps.diary.models import DayLog, MealEntry
from apps.market.models import BaseFood, MarketItem
from apps.market.services import get_week_start, regenerate_weekly_market
from apps.recipes.models import Recipe, RecipeFavorite
from apps.users.models import User


def _make_recipe(name, ingredients):
    return Recipe.objects.create(
        name=name,
        meal_type=Recipe.MEAL_LUNCH,
        prep_time_min=20,
        difficulty=Recipe.DIFFICULTY_EASY,
        calories=500,
        protein_g="40.0",
        carbs_g="40.0",
        fat_g="15.0",
        fiber_g="8.0",
        ingredients=ingredients,
        steps=["step"],
    )


class WeekStartTest(APITestCase):
    def test_week_start_is_monday(self):
        wed = date(2026, 5, 20)  # Wednesday
        assert get_week_start(wed) == date(2026, 5, 18)

    def test_week_start_already_monday(self):
        mon = date(2026, 5, 18)
        assert get_week_start(mon) == mon

    def test_sunday_evening_in_colombia_stays_in_the_same_week(self):
        # Monday 2026-05-18 01:00 UTC is Sunday 20:00 in Bogota.
        now = datetime(2026, 5, 18, 1, 0, tzinfo=UTC)
        with patch("django.utils.timezone.now", return_value=now):
            assert get_week_start() == date(2026, 5, 11)


class RegenerateWeeklyMarketTest(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user(
            email="m@example.com", name="M", password="x"
        )
        self.user.is_celiaca = True
        self.user.is_lactosa = True
        self.user.save()

        BaseFood.objects.create(
            name="Pollo",
            category=BaseFood.CATEGORY_PROTEIN,
            default_unit="kg",
            is_sin_tacc=True,
            is_sin_lactosa=True,
        )
        BaseFood.objects.create(
            name="Leche",
            category=BaseFood.CATEGORY_DAIRY,
            default_unit="L",
            is_sin_tacc=True,
            is_sin_lactosa=False,
        )
        BaseFood.objects.create(
            name="Pan común",
            category=BaseFood.CATEGORY_GRAIN,
            default_unit="kg",
            is_sin_tacc=False,
            is_sin_lactosa=True,
        )

    def test_filters_base_by_user_conditions(self):
        market = regenerate_weekly_market(self.user, force=False)
        names = set(market.items.values_list("name", flat=True))
        assert "Pollo" in names
        assert "Leche" not in names  # filtered: lactosa
        assert "Pan común" not in names  # filtered: celiaca

    def test_idempotent_without_force(self):
        market1 = regenerate_weekly_market(self.user, force=False)
        count1 = market1.items.count()
        market2 = regenerate_weekly_market(self.user, force=False)
        assert market1.pk == market2.pk
        assert market2.items.count() == count1

    def test_force_wipes_and_repopulates(self):
        market = regenerate_weekly_market(self.user, force=False)
        market.items.create(name="Custom thing", source=MarketItem.SOURCE_CUSTOM)
        regen = regenerate_weekly_market(self.user, force=True)
        assert regen.items.filter(name="Custom thing").count() == 0

    def test_favorites_and_diary_dedup_case_insensitive(self):
        recipe = _make_recipe("Bowl", ingredients=["Pollo", "Quinoa", "Espinaca"])
        RecipeFavorite.objects.create(user=self.user, recipe=recipe)

        day = DayLog.objects.create(user=self.user, date=timezone.localdate())
        MealEntry.objects.create(
            day_log=day,
            meal_type=MealEntry.MEAL_LUNCH,
            food_name="quinoa",  # same as recipe ingredient, different case
        )
        MealEntry.objects.create(
            day_log=day,
            meal_type=MealEntry.MEAL_DINNER,
            food_name="Palta",
        )

        market = regenerate_weekly_market(self.user, force=True)
        names_lower = [n.lower() for n in market.items.values_list("name", flat=True)]
        # "pollo" comes from base; favorite "Pollo" should not duplicate
        assert names_lower.count("pollo") == 1
        # "quinoa" from favorite + diary → should appear once
        assert names_lower.count("quinoa") == 1
        # diary-only item present
        assert "palta" in names_lower

    def test_ignores_diary_entries_older_than_seven_days(self):
        old = DayLog.objects.create(
            user=self.user, date=timezone.localdate() - timedelta(days=30)
        )
        MealEntry.objects.create(
            day_log=old,
            meal_type=MealEntry.MEAL_LUNCH,
            food_name="ItemAntiguo",
        )
        market = regenerate_weekly_market(self.user, force=True)
        assert not market.items.filter(name__iexact="ItemAntiguo").exists()
