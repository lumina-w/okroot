from datetime import timedelta

from django.db import IntegrityError
from django.test import TestCase
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase

from apps.recipes.models import Recipe, RecipeFavorite
from apps.users.models import User

LIST_URL = "/api/recipes/"
DETAIL_URL = "/api/recipes/{}/"
FAVORITE_URL = "/api/recipes/{}/favorite/"
SHOPPING_LIST_URL = "/api/recipes/shopping-list/"


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------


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
        "description": "Receta de prueba.",
        "meal_type": Recipe.MEAL_LUNCH,
        "prep_time_min": 20,
        "difficulty": Recipe.DIFFICULTY_EASY,
        "calories": 500,
        "protein_g": "40.0",
        "carbs_g": "45.0",
        "fat_g": "15.0",
        "fiber_g": "8.0",
        "is_sin_tacc": True,
        "is_sin_lactosa": True,
        "is_sin_azucar": True,
        "is_bajo_ig": True,
        "ingredients": ["pollo", "arroz", "espinacas"],
        "steps": ["Cocinar arroz.", "Cocinar pollo.", "Servir."],
        "is_published": True,
    }
    base.update(overrides)
    if (
        base.get("is_sin_tacc", True) is False
        or base.get("is_sin_lactosa", True) is False
        or base.get("is_sin_azucar", True) is False
    ):
        # Bypass full_clean for recipes that would fail business rule validation
        obj = Recipe(**base)
        Recipe.objects.bulk_create([obj])
        return Recipe.objects.get(name=base["name"])
    return Recipe.objects.create(**base)


# ---------------------------------------------------------------------------
# Model tests
# ---------------------------------------------------------------------------


class IngredientAvailabilityTests(TestCase):
    def test_specialty_list_is_nonempty(self):
        from apps.recipes.ingredient_availability import SPECIALTY_INGREDIENTS

        self.assertTrue(len(SPECIALTY_INGREDIENTS) > 0)

    def test_salmon_is_specialty(self):
        from apps.recipes.ingredient_availability import SPECIALTY_INGREDIENTS

        self.assertIn("salmón", SPECIALTY_INGREDIENTS)

    def test_seed_command_marks_salmon_recipe_as_specialty(self):
        from apps.recipes.management.commands.seed_recipes import _has_specialty

        self.assertTrue(_has_specialty(["200g salmón fresco", "150g camote"]))

    def test_seed_command_marks_common_recipe_as_local(self):
        from apps.recipes.management.commands.seed_recipes import _has_specialty

        self.assertFalse(
            _has_specialty(["300g pechuga de pollo", "arroz", "espinacas"])
        )


class RecipeModelTests(TestCase):
    def test_recipe_creation_with_all_fields(self):
        recipe = make_recipe(name="Pollo con Quinua")
        self.assertEqual(recipe.name, "Pollo con Quinua")
        self.assertEqual(recipe.meal_type, Recipe.MEAL_LUNCH)
        self.assertTrue(recipe.is_published)
        self.assertIsNone(recipe.image_url)

    def test_recipe_favorite_unique_together(self):
        user = make_user("model@test.com")
        recipe = make_recipe()
        RecipeFavorite.objects.create(user=user, recipe=recipe)
        with self.assertRaises(IntegrityError):
            RecipeFavorite.objects.create(user=user, recipe=recipe)

    def test_str_includes_meal_type(self):
        recipe = make_recipe(name="Salmón")
        self.assertIn("Salmón", str(recipe))
        self.assertIn(recipe.meal_type, str(recipe))


# ---------------------------------------------------------------------------
# List endpoint tests
# ---------------------------------------------------------------------------


class RecipeListTests(APITestCase):
    def setUp(self):
        self.user = make_user("list@test.com")

    def test_unauthenticated_returns_401(self):
        response = self.client.get(LIST_URL)
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_only_published_recipes_returned(self):
        make_recipe(name="Publicada")
        make_recipe(name="Borrador", is_published=False)
        self.client.force_authenticate(user=self.user)
        response = self.client.get(LIST_URL)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        names = [r["name"] for r in response.data["results"]]
        self.assertIn("Publicada", names)
        self.assertNotIn("Borrador", names)

    def test_celiac_user_never_sees_gluten_recipes(self):
        self.user.is_celiaca = True
        self.user.save()
        make_recipe(name="Sin TACC")
        gluten = Recipe(
            name="Con Gluten",
            description="test",
            meal_type="lunch",
            prep_time_min=20,
            difficulty="easy",
            calories=500,
            protein_g="40.0",
            carbs_g="45.0",
            fat_g="15.0",
            fiber_g="8.0",
            is_sin_tacc=False,
            is_sin_lactosa=True,
            is_sin_azucar=True,
            is_bajo_ig=True,
            ingredients=["trigo"],
            steps=["Cocinar."],
            is_published=True,
        )
        Recipe.objects.bulk_create([gluten])
        self.client.force_authenticate(user=self.user)
        response = self.client.get(LIST_URL)
        names = [r["name"] for r in response.data["results"]]
        self.assertNotIn("Con Gluten", names)
        self.assertIn("Sin TACC", names)

    def test_meal_type_filter(self):
        make_recipe(
            name="Desayuno",
            meal_type="breakfast",
            protein_g="22.0",
            fiber_g="3.0",
            calories=350,
        )
        make_recipe(name="Almuerzo", meal_type="lunch")
        self.client.force_authenticate(user=self.user)
        response = self.client.get(LIST_URL, {"meal_type": "breakfast"})
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        names = [r["name"] for r in response.data["results"]]
        self.assertIn("Desayuno", names)
        self.assertNotIn("Almuerzo", names)

    def test_min_protein_filter(self):
        make_recipe(name="Alta Proteína", protein_g="45.0")
        make_recipe(
            name="Baja Proteína",
            protein_g="20.0",
            meal_type="breakfast",
            fiber_g="3.0",
            calories=350,
        )
        self.client.force_authenticate(user=self.user)
        response = self.client.get(LIST_URL, {"min_protein": "40"})
        names = [r["name"] for r in response.data["results"]]
        self.assertIn("Alta Proteína", names)
        self.assertNotIn("Baja Proteína", names)

    def test_max_prep_filter(self):
        make_recipe(name="Rápida", prep_time_min=15)
        make_recipe(name="Lenta", prep_time_min=60)
        self.client.force_authenticate(user=self.user)
        response = self.client.get(LIST_URL, {"max_prep": "20"})
        names = [r["name"] for r in response.data["results"]]
        self.assertIn("Rápida", names)
        self.assertNotIn("Lenta", names)

    def test_difficulty_filter(self):
        make_recipe(name="Fácil", difficulty="easy")
        make_recipe(name="Media", difficulty="medium")
        self.client.force_authenticate(user=self.user)
        response = self.client.get(LIST_URL, {"difficulty": "easy"})
        names = [r["name"] for r in response.data["results"]]
        self.assertIn("Fácil", names)
        self.assertNotIn("Media", names)

    def test_favorites_filter(self):
        fav = make_recipe(name="Favorita")
        make_recipe(name="No Favorita")
        RecipeFavorite.objects.create(user=self.user, recipe=fav)
        self.client.force_authenticate(user=self.user)
        response = self.client.get(LIST_URL, {"favorites": "true"})
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        names = [r["name"] for r in response.data["results"]]
        self.assertIn("Favorita", names)
        self.assertNotIn("No Favorita", names)
        self.assertTrue(response.data["results"][0]["is_favorited"])

    def test_invalid_filter_returns_400(self):
        self.client.force_authenticate(user=self.user)
        response = self.client.get(LIST_URL, {"meal_type": "brunch"})
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)


# ---------------------------------------------------------------------------
# Detail endpoint tests
# ---------------------------------------------------------------------------


class RecipeDetailTests(APITestCase):
    def setUp(self):
        self.user = make_user("detail@test.com")
        self.recipe = make_recipe(name="Pollo al horno")

    def test_detail_returns_is_favorited_false(self):
        self.client.force_authenticate(user=self.user)
        response = self.client.get(DETAIL_URL.format(self.recipe.pk))
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertFalse(response.data["data"]["is_favorited"])
        self.assertIn("ingredients", response.data["data"])

    def test_detail_returns_is_favorited_true(self):
        RecipeFavorite.objects.create(user=self.user, recipe=self.recipe)
        self.client.force_authenticate(user=self.user)
        response = self.client.get(DETAIL_URL.format(self.recipe.pk))
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertTrue(response.data["data"]["is_favorited"])

    def test_unpublished_recipe_returns_404(self):
        self.recipe.is_published = False
        self.recipe.save()
        self.client.force_authenticate(user=self.user)
        response = self.client.get(DETAIL_URL.format(self.recipe.pk))
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)


# ---------------------------------------------------------------------------
# Favorite endpoint tests
# ---------------------------------------------------------------------------


class RecipeFavoriteTests(APITestCase):
    def setUp(self):
        self.user = make_user("fav@test.com")
        self.recipe = make_recipe(name="Receta Favorita")

    def test_post_favorite_returns_201(self):
        self.client.force_authenticate(user=self.user)
        response = self.client.post(FAVORITE_URL.format(self.recipe.pk))
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(RecipeFavorite.objects.count(), 1)

    def test_post_existing_favorite_returns_200(self):
        RecipeFavorite.objects.create(user=self.user, recipe=self.recipe)
        self.client.force_authenticate(user=self.user)
        response = self.client.post(FAVORITE_URL.format(self.recipe.pk))
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(RecipeFavorite.objects.count(), 1)

    def test_delete_favorite_returns_204(self):
        RecipeFavorite.objects.create(user=self.user, recipe=self.recipe)
        self.client.force_authenticate(user=self.user)
        response = self.client.delete(FAVORITE_URL.format(self.recipe.pk))
        self.assertEqual(response.status_code, status.HTTP_204_NO_CONTENT)
        self.assertEqual(RecipeFavorite.objects.count(), 0)

    def test_delete_nonexistent_favorite_returns_404(self):
        self.client.force_authenticate(user=self.user)
        response = self.client.delete(FAVORITE_URL.format(self.recipe.pk))
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_favorites_filter_shows_added_recipe(self):
        self.client.force_authenticate(user=self.user)
        self.client.post(FAVORITE_URL.format(self.recipe.pk))
        response = self.client.get(LIST_URL, {"favorites": "true"})
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        ids = [r["id"] for r in response.data["results"]]
        self.assertIn(self.recipe.pk, ids)


# ---------------------------------------------------------------------------
# Shopping list endpoint tests
# ---------------------------------------------------------------------------


def make_day_log(user, date=None):
    from apps.diary.models import DayLog

    return DayLog.objects.create(user=user, date=date or timezone.localdate())


def make_meal_entry(day_log, recipe):
    from apps.diary.models import MealEntry

    return MealEntry.objects.create(
        day_log=day_log,
        meal_type="lunch",
        recipe=recipe,
        food_name=recipe.name,
    )


class ShoppingListTests(APITestCase):
    def setUp(self):
        self.user = make_user("shopping@test.com")
        self.client.force_authenticate(user=self.user)

    def test_unauthenticated_returns_401(self):
        from rest_framework.test import APIClient

        anon = APIClient()
        response = anon.get(SHOPPING_LIST_URL)
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_empty_list_returns_zero_items(self):
        response = self.client.get(SHOPPING_LIST_URL)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        data = response.data["data"]
        self.assertEqual(data["total_items"], 0)
        self.assertIn("generated_at", data)
        self.assertIn("categories", data)

    def test_favorite_ingredients_included(self):
        recipe = make_recipe(ingredients=["pollo", "arroz", "espinaca"])
        RecipeFavorite.objects.create(user=self.user, recipe=recipe)
        response = self.client.get(SHOPPING_LIST_URL)
        data = response.data["data"]
        self.assertEqual(data["total_items"], 3)
        all_items = [i for cat in data["categories"].values() for i in cat]
        self.assertIn("pollo", all_items)
        self.assertIn("arroz", all_items)
        self.assertIn("espinaca", all_items)

    def test_diary_ingredients_included(self):
        recipe = make_recipe(name="Receta Diary", ingredients=["salmón", "quinua"])
        day_log = make_day_log(self.user)
        make_meal_entry(day_log, recipe)
        response = self.client.get(SHOPPING_LIST_URL)
        data = response.data["data"]
        self.assertEqual(data["total_items"], 2)
        all_items = [i for cat in data["categories"].values() for i in cat]
        self.assertIn("salmón", all_items)
        self.assertIn("quinua", all_items)

    def test_deduplication_across_sources(self):
        recipe1 = make_recipe(name="R1", ingredients=["pollo", "arroz"])
        recipe2 = make_recipe(name="R2", ingredients=["pollo", "brócolí"])
        RecipeFavorite.objects.create(user=self.user, recipe=recipe1)
        RecipeFavorite.objects.create(user=self.user, recipe=recipe2)
        response = self.client.get(SHOPPING_LIST_URL)
        data = response.data["data"]
        all_items = [i for cat in data["categories"].values() for i in cat]
        self.assertEqual(all_items.count("pollo"), 1)
        self.assertEqual(data["total_items"], 3)

    def test_diary_recipe_also_in_favorites_not_duplicated(self):
        recipe = make_recipe(name="Doble Fuente", ingredients=["tomate", "cebolla"])
        RecipeFavorite.objects.create(user=self.user, recipe=recipe)
        day_log = make_day_log(self.user)
        make_meal_entry(day_log, recipe)
        response = self.client.get(SHOPPING_LIST_URL)
        data = response.data["data"]
        self.assertEqual(data["total_items"], 2)

    def test_categorization_places_items_correctly(self):
        recipe = make_recipe(
            name="Multi-Cat",
            ingredients=[
                "pechuga de pollo",
                "brócoli",
                "arroz integral",
                "aceite de oliva",
            ],
        )
        RecipeFavorite.objects.create(user=self.user, recipe=recipe)
        response = self.client.get(SHOPPING_LIST_URL)
        cats = response.data["data"]["categories"]
        prot_names = [i.lower() for i in cats["proteínas"]]
        self.assertTrue(any("pechuga" in n for n in prot_names))
        veg_names = [i.lower() for i in cats["verduras"]]
        self.assertTrue(any("brócoli" in n for n in veg_names))
        carb_names = [i.lower() for i in cats["carbohidratos"]]
        self.assertTrue(any("arroz" in n for n in carb_names))
        fat_names = [i.lower() for i in cats["grasas"]]
        self.assertTrue(any("aceite" in n for n in fat_names))

    def test_diary_older_than_7_days_excluded(self):
        recipe = make_recipe(name="Receta Vieja", ingredients=["fideos", "tomate"])
        old_date = timezone.localdate() - timedelta(days=8)
        day_log = make_day_log(self.user, date=old_date)
        make_meal_entry(day_log, recipe)
        response = self.client.get(SHOPPING_LIST_URL)
        self.assertEqual(response.data["data"]["total_items"], 0)

    def test_other_users_favorites_not_included(self):
        other = make_user("other_shopping@test.com")
        recipe = make_recipe(name="Receta Ajena", ingredients=["lechuga", "pepino"])
        RecipeFavorite.objects.create(user=other, recipe=recipe)
        response = self.client.get(SHOPPING_LIST_URL)
        self.assertEqual(response.data["data"]["total_items"], 0)

    def test_response_has_all_category_keys(self):
        response = self.client.get(SHOPPING_LIST_URL)
        cats = response.data["data"]["categories"]
        for key in ["proteínas", "verduras", "carbohidratos", "grasas", "otros"]:
            self.assertIn(key, cats)


# ---------------------------------------------------------------------------
# local_only filter and prefer_local_ingredients tests
# ---------------------------------------------------------------------------


class LocalOnlyFilterTests(APITestCase):
    def setUp(self):
        self.user = make_user("localonly@test.com")
        self.local_recipe = make_recipe(
            name="Receta Local",
            ingredients=["pollo", "arroz", "tomate"],
        )
        self.specialty_recipe = make_recipe(
            name="Receta Especialidad",
            ingredients=["salmón fresco", "quinoa negra"],
        )
        self.specialty_recipe.requires_specialty_ingredients = True
        self.specialty_recipe.save()
        self.client.force_authenticate(user=self.user)

    def test_local_only_true_excludes_specialty_recipes(self):
        response = self.client.get(LIST_URL, {"local_only": "true"})
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        names = [r["name"] for r in response.data["results"]]
        self.assertIn("Receta Local", names)
        self.assertNotIn("Receta Especialidad", names)

    def test_local_only_false_includes_specialty_recipes(self):
        response = self.client.get(LIST_URL, {"local_only": "false"})
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        names = [r["name"] for r in response.data["results"]]
        self.assertIn("Receta Local", names)
        self.assertIn("Receta Especialidad", names)

    def test_no_filter_includes_all_recipes(self):
        response = self.client.get(LIST_URL)
        names = [r["name"] for r in response.data["results"]]
        self.assertIn("Receta Local", names)
        self.assertIn("Receta Especialidad", names)

    def test_requires_specialty_ingredients_field_in_response(self):
        response = self.client.get(LIST_URL)
        results = {r["name"]: r for r in response.data["results"]}
        self.assertFalse(results["Receta Local"]["requires_specialty_ingredients"])
        self.assertTrue(
            results["Receta Especialidad"]["requires_specialty_ingredients"]
        )

    def test_prefer_local_ingredients_silently_excludes_specialty(self):
        self.user.prefer_local_ingredients = True
        self.user.save()
        response = self.client.get(LIST_URL)
        names = [r["name"] for r in response.data["results"]]
        self.assertIn("Receta Local", names)
        self.assertNotIn("Receta Especialidad", names)

    def test_prefer_local_false_shows_all_recipes(self):
        response = self.client.get(LIST_URL)
        names = [r["name"] for r in response.data["results"]]
        self.assertIn("Receta Local", names)
        self.assertIn("Receta Especialidad", names)

    def test_prefer_local_and_local_only_together_still_excludes(self):
        self.user.prefer_local_ingredients = True
        self.user.save()
        response = self.client.get(LIST_URL, {"local_only": "true"})
        names = [r["name"] for r in response.data["results"]]
        self.assertNotIn("Receta Especialidad", names)


class PreferLocalIngredientsProfileTests(APITestCase):
    def setUp(self):
        self.user = make_user("preflocal@test.com")
        self.client.force_authenticate(user=self.user)

    def test_prefer_local_ingredients_in_me_response(self):
        response = self.client.get("/api/auth/me/")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn("prefer_local_ingredients", response.data["data"])
        self.assertFalse(response.data["data"]["prefer_local_ingredients"])

    def test_patch_prefer_local_ingredients_true(self):
        response = self.client.patch(
            "/api/auth/profile/",
            {"prefer_local_ingredients": True},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertTrue(response.data["data"]["prefer_local_ingredients"])
        self.user.refresh_from_db()
        self.assertTrue(self.user.prefer_local_ingredients)

    def test_patch_prefer_local_ingredients_false(self):
        self.user.prefer_local_ingredients = True
        self.user.save()
        response = self.client.patch(
            "/api/auth/profile/",
            {"prefer_local_ingredients": False},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertFalse(response.data["data"]["prefer_local_ingredients"])
        self.user.refresh_from_db()
        self.assertFalse(self.user.prefer_local_ingredients)
