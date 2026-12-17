from django.core.exceptions import ValidationError
from django.test import TestCase

from apps.recipes.models import Recipe


def recipe_data(**overrides):
    data = {
        "name": "Chicken Quinoa",
        "description": "Balanced chicken quinoa recipe.",
        "meal_type": Recipe.MEAL_LUNCH,
        "prep_time_min": 25,
        "difficulty": Recipe.DIFFICULTY_EASY,
        "calories": 520,
        "protein_g": "40.0",
        "carbs_g": "45.0",
        "fat_g": "16.0",
        "fiber_g": "8.0",
        "is_sin_tacc": True,
        "is_sin_lactosa": True,
        "is_sin_azucar": True,
        "is_bajo_ig": True,
        "ingredients": ["chicken", "quinoa", "spinach"],
        "steps": ["Cook quinoa.", "Grill chicken.", "Serve with spinach."],
        "is_published": True,
    }
    data.update(overrides)
    return data


class RecipeModelTest(TestCase):
    def test_valid_recipe_creation(self):
        recipe = Recipe.objects.create(**recipe_data())
        self.assertEqual(recipe.name, "Chicken Quinoa")
        self.assertTrue(recipe.is_published)
        self.assertIn("Chicken Quinoa", str(recipe))
        self.assertIn(recipe.meal_type, str(recipe))

    def test_business_rules_are_enforced(self):
        recipe = Recipe(**recipe_data(protein_g="20.0"))
        with self.assertRaises(ValidationError):
            recipe.full_clean()

    def test_recipes_must_be_free_from_restricted_ingredients(self):
        recipe = Recipe(**recipe_data(is_sin_tacc=False))
        with self.assertRaises(ValidationError):
            recipe.full_clean()
