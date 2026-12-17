"""Tests for the shopping-list generator and its endpoint.

The current implementation pulls ingredient strings from the
``Recipe.ingredients`` JSONField on favorites + recently-used diary
entries, deduplicates them case-insensitively, and bucketises them by
keyword into a fixed set of categories
(``proteínas``, ``verduras``, ``carbohidratos``, ``grasas``, ``otros``).
There is no separate ``RecipeIngredient`` model, no quantities, and no
units in this version.
"""

from datetime import timedelta

from django.test import TestCase
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase

from apps.diary.models import DayLog, MealEntry
from apps.recipes.models import Recipe, RecipeFavorite
from apps.recipes.services import get_shopping_list_for_user
from apps.users.models import User


def make_user(email, **kwargs):
    return User.objects.create_user(
        email=email,
        name=kwargs.pop("name", "T"),
        password="testpass123",
        **kwargs,
    )


def make_recipe(name, ingredients, **overrides):
    base = {
        "name": name,
        "description": "test",
        "meal_type": Recipe.MEAL_LUNCH,
        "prep_time_min": 20,
        "difficulty": Recipe.DIFFICULTY_EASY,
        "calories": 500,
        "protein_g": "40.0",
        "carbs_g": "40.0",
        "fat_g": "10.0",
        "fiber_g": "8.0",
        "ingredients": ingredients,
        "steps": ["cocinar"],
        "is_published": True,
    }
    base.update(overrides)
    return Recipe.objects.create(**base)


class GetShoppingListForUserTest(TestCase):
    def setUp(self):
        self.user = make_user("shop@example.com")

    def test_empty_when_no_favorites(self):
        result = get_shopping_list_for_user(user=self.user)
        self.assertEqual(result["total_items"], 0)
        # All known categories present, all empty.
        self.assertEqual(
            sorted(result["categories"]),
            sorted(["proteínas", "verduras", "carbohidratos", "grasas", "otros"]),
        )
        for items in result["categories"].values():
            self.assertEqual(items, [])

    def test_favorites_contribute_ingredients(self):
        recipe = make_recipe("Pollo Quinua", ["pollo", "quinoa", "espinaca"])
        RecipeFavorite.objects.create(user=self.user, recipe=recipe)

        result = get_shopping_list_for_user(user=self.user)
        self.assertEqual(result["total_items"], 3)
        self.assertIn("pollo", result["categories"]["proteínas"])
        self.assertIn("quinoa", result["categories"]["carbohidratos"])
        self.assertIn("espinaca", result["categories"]["verduras"])

    def test_deduplicates_case_insensitively_across_recipes(self):
        r1 = make_recipe("R1", ["Pollo", "quinoa"])
        r2 = make_recipe("R2", ["pollo", "espinaca"])
        RecipeFavorite.objects.create(user=self.user, recipe=r1)
        RecipeFavorite.objects.create(user=self.user, recipe=r2)

        result = get_shopping_list_for_user(user=self.user)
        proteinas_lower = [p.lower() for p in result["categories"]["proteínas"]]
        self.assertEqual(proteinas_lower.count("pollo"), 1)
        self.assertEqual(result["total_items"], 3)

    def test_diary_entries_with_recipe_within_window(self):
        recipe = make_recipe("Almuerzo", ["arroz", "lentejas"])
        day_log = DayLog.objects.create(user=self.user, date=timezone.localdate())
        MealEntry.objects.create(
            day_log=day_log,
            meal_type="lunch",
            food_name="Almuerzo",
            recipe=recipe,
        )
        result = get_shopping_list_for_user(user=self.user)
        self.assertEqual(result["total_items"], 2)
        self.assertIn("arroz", result["categories"]["carbohidratos"])
        self.assertIn("lentejas", result["categories"]["carbohidratos"])

    def test_diary_entries_outside_window_excluded(self):
        recipe = make_recipe("Viejo", ["pollo"])
        old_date = timezone.localdate() - timedelta(days=10)
        day_log = DayLog.objects.create(user=self.user, date=old_date)
        MealEntry.objects.create(
            day_log=day_log,
            meal_type="lunch",
            food_name="Viejo",
            recipe=recipe,
        )
        result = get_shopping_list_for_user(user=self.user)
        self.assertEqual(result["total_items"], 0)

    def test_only_includes_own_favorites(self):
        other = make_user("other@example.com")
        recipe = make_recipe("Theirs", ["secret"])
        RecipeFavorite.objects.create(user=other, recipe=recipe)

        result = get_shopping_list_for_user(user=self.user)
        self.assertEqual(result["total_items"], 0)

    def test_unknown_ingredient_lands_in_otros(self):
        recipe = make_recipe("Raro", ["miso", "kombucha"])
        RecipeFavorite.objects.create(user=self.user, recipe=recipe)

        result = get_shopping_list_for_user(user=self.user)
        otros = result["categories"]["otros"]
        self.assertIn("miso", otros)
        self.assertIn("kombucha", otros)


class ShoppingListViewTest(APITestCase):
    """GET /api/recipes/shopping-list/"""

    def setUp(self):
        self.user = make_user("sl@example.com")
        self.client.force_authenticate(user=self.user)

    def test_unauthenticated(self):
        self.client.force_authenticate(user=None)
        response = self.client.get("/api/recipes/shopping-list/")
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_empty(self):
        response = self.client.get("/api/recipes/shopping-list/")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["data"]["total_items"], 0)
        for items in response.data["data"]["categories"].values():
            self.assertEqual(items, [])

    def test_favorites_appear_in_response(self):
        recipe = make_recipe("Mix", ["pollo", "arroz"])
        RecipeFavorite.objects.create(user=self.user, recipe=recipe)

        response = self.client.get("/api/recipes/shopping-list/")
        data = response.data["data"]
        self.assertEqual(data["total_items"], 2)
        self.assertIn("pollo", data["categories"]["proteínas"])
        self.assertIn("arroz", data["categories"]["carbohidratos"])
