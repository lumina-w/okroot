from rest_framework import status
from rest_framework.test import APITestCase

from apps.recipes.models import Recipe
from apps.users.models import User


def make_recipe(name, **overrides):
    base = {
        "name": name,
        "description": "test",
        "meal_type": Recipe.MEAL_LUNCH,
        "prep_time_min": 20,
        "difficulty": Recipe.DIFFICULTY_EASY,
        "calories": 500,
        "protein_g": "40.0",
        "carbs_g": "40.0",
        "fat_g": "15.0",
        "fiber_g": "8.0",
        "ingredients": ["pollo", "arroz"],
        "steps": ["cocinar"],
        "is_published": True,
    }
    base.update(overrides)
    return Recipe.objects.create(**base)


class RecipeListViewTest(APITestCase):
    """GET /api/recipes/ filtering by local_only / prefer_local_ingredients."""

    def setUp(self):
        self.user = User.objects.create_user(
            email="r@example.com",
            name="R",
            password="testpass123",
        )
        self.local = make_recipe("Local Stew")
        self.specialty = make_recipe(
            "Imported Truffle Risotto",
            requires_specialty_ingredients=True,
        )

    def test_list_unauthenticated(self):
        response = self.client.get("/api/recipes/")
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_list_no_filter_returns_all(self):
        self.client.force_authenticate(user=self.user)
        response = self.client.get("/api/recipes/")
        names = [r["name"] for r in response.data["results"]]
        self.assertIn("Local Stew", names)
        self.assertIn("Imported Truffle Risotto", names)

    def test_list_local_only_true_excludes_specialty(self):
        self.client.force_authenticate(user=self.user)
        response = self.client.get("/api/recipes/?local_only=true")
        names = [r["name"] for r in response.data["results"]]
        self.assertEqual(names, ["Local Stew"])

    def test_prefer_local_applies_silently(self):
        self.user.prefer_local_ingredients = True
        self.user.save()
        self.client.force_authenticate(user=self.user)
        response = self.client.get("/api/recipes/")
        names = [r["name"] for r in response.data["results"]]
        self.assertEqual(names, ["Local Stew"])

    def test_user_preference_takes_precedence_over_local_only_false(self):
        # `prefer_local_ingredients` is applied unconditionally by
        # get_available_recipes_for_user, so ?local_only=false on the URL
        # does NOT override it.
        self.user.prefer_local_ingredients = True
        self.user.save()
        self.client.force_authenticate(user=self.user)
        response = self.client.get("/api/recipes/?local_only=false")
        names = [r["name"] for r in response.data["results"]]
        self.assertEqual(names, ["Local Stew"])
        self.assertNotIn("Imported Truffle Risotto", names)
