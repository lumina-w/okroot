from io import StringIO

from django.core.exceptions import ValidationError
from django.core.management import call_command
from django.test import TestCase

from apps.recipes.models import Recipe
from apps.recipes.seed_data import RECIPES, seed_recipes

VALID_MEAL_TYPES = {c[0] for c in Recipe.MEAL_TYPES}
VALID_DIFFICULTIES = {c[0] for c in Recipe.DIFFICULTY}


class SeedDataCatalogTests(TestCase):
    """#5 — curated recipe catalog loads from a single source, idempotently."""

    def test_catalog_has_at_least_50_recipes(self):
        self.assertGreaterEqual(len(RECIPES), 50)

    def test_seed_command_loads_full_catalog(self):
        out = StringIO()
        call_command("seed_recipes", stdout=out)
        self.assertEqual(Recipe.objects.count(), len(RECIPES))

    def test_seed_function_returns_created_count(self):
        created = seed_recipes(Recipe)
        self.assertEqual(created, len(RECIPES))

    def test_seed_is_idempotent_no_duplicates(self):
        self.assertEqual(seed_recipes(Recipe), len(RECIPES))
        # Second run must not create or duplicate anything.
        self.assertEqual(seed_recipes(Recipe), 0)
        self.assertEqual(Recipe.objects.count(), len(RECIPES))

    def test_command_is_idempotent(self):
        call_command("seed_recipes", stdout=StringIO())
        call_command("seed_recipes", stdout=StringIO())
        self.assertEqual(Recipe.objects.count(), len(RECIPES))

    def test_every_recipe_has_valid_dietary_restrictions(self):
        seed_recipes(Recipe)
        for recipe in Recipe.objects.all():
            self.assertTrue(recipe.is_sin_tacc, recipe.name)
            self.assertTrue(recipe.is_sin_lactosa, recipe.name)
            self.assertTrue(recipe.is_sin_azucar, recipe.name)

    def test_every_recipe_passes_model_validation(self):
        seed_recipes(Recipe)
        for recipe in Recipe.objects.all():
            try:
                recipe.full_clean()
            except ValidationError as exc:  # pragma: no cover - failure detail
                self.fail(f"{recipe.name} failed validation: {exc}")

    def test_every_recipe_has_valid_enums_and_content(self):
        seed_recipes(Recipe)
        for recipe in Recipe.objects.all():
            self.assertIn(recipe.meal_type, VALID_MEAL_TYPES, recipe.name)
            self.assertIn(recipe.difficulty, VALID_DIFFICULTIES, recipe.name)
            self.assertTrue(recipe.ingredients, recipe.name)
            self.assertTrue(recipe.steps, recipe.name)
            self.assertGreater(recipe.calories, 0, recipe.name)

    def test_recipe_names_are_unique(self):
        names = [r["name"] for r in RECIPES]
        self.assertEqual(len(names), len(set(names)))

    def test_specialty_ingredients_flagged(self):
        seed_recipes(Recipe)
        salmon = Recipe.objects.get(name="Filete de salmón con camote y brócoli")
        self.assertTrue(salmon.requires_specialty_ingredients)
        local = Recipe.objects.get(
            name="Pechuga de pollo con arroz integral y zanahoria"
        )
        self.assertFalse(local.requires_specialty_ingredients)

    def test_all_meal_types_represented(self):
        seed_recipes(Recipe)
        present = set(Recipe.objects.values_list("meal_type", flat=True))
        self.assertEqual(present, VALID_MEAL_TYPES)
