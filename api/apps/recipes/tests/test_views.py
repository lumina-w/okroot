from rest_framework import status
from rest_framework.test import APITestCase

from apps.recipes.models import Recipe, RecipeFavorite
from apps.users.models import User, UserTrigger


def create_recipe(**overrides):
    index = Recipe.objects.count() + 1
    data = {
        "name": f"Recipe {index}",
        "description": "Production-ready test recipe.",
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
        "steps": ["Cook quinoa.", "Grill chicken.", "Serve."],
        "is_published": True,
    }
    data.update(overrides)
    return Recipe.objects.create(**data)


class RecipeViewTest(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user(
            email="recipes@example.com",
            name="Recipes User",
            password="testpass123",
        )

    def test_list_recipes_filters_published_and_query_params(self):
        matching = create_recipe(
            name="Fast Protein Lunch",
            meal_type=Recipe.MEAL_LUNCH,
            prep_time_min=20,
            protein_g="45.0",
            difficulty=Recipe.DIFFICULTY_EASY,
            is_bajo_ig=True,
        )
        create_recipe(
            name="Slow Protein Lunch",
            meal_type=Recipe.MEAL_LUNCH,
            prep_time_min=45,
            protein_g="45.0",
        )
        create_recipe(name="Draft Lunch", is_published=False)
        self.client.force_authenticate(user=self.user)

        response = self.client.get(
            "/api/recipes/",
            {
                "meal_type": Recipe.MEAL_LUNCH,
                "min_protein": "40",
                "max_prep": "30",
                "difficulty": Recipe.DIFFICULTY_EASY,
                "bajo_ig": "true",
            },
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        results = response.data["results"]
        self.assertEqual(len(results), 1)
        self.assertEqual(results[0]["id"], matching.id)

    def test_condition_based_filtering_works(self):
        self.user.is_celiaca = True
        self.user.is_lactosa = True
        self.user.is_diabetica = True
        self.user.save()
        allowed = create_recipe(name="Allowed Recipe")
        Recipe.objects.bulk_create(
            [
                Recipe(
                    **{
                        **{
                            field.name: getattr(allowed, field.name)
                            for field in Recipe._meta.fields
                            if field.name not in {"id", "name", "is_sin_tacc"}
                        },
                        "name": "Gluten Recipe",
                        "is_sin_tacc": False,
                    }
                ),
                Recipe(
                    **{
                        **{
                            field.name: getattr(allowed, field.name)
                            for field in Recipe._meta.fields
                            if field.name not in {"id", "name", "is_sin_lactosa"}
                        },
                        "name": "Lactose Recipe",
                        "is_sin_lactosa": False,
                    }
                ),
                Recipe(
                    **{
                        **{
                            field.name: getattr(allowed, field.name)
                            for field in Recipe._meta.fields
                            if field.name not in {"id", "name", "is_sin_azucar"}
                        },
                        "name": "Sugar Recipe",
                        "is_sin_azucar": False,
                    }
                ),
            ]
        )
        self.client.force_authenticate(user=self.user)

        response = self.client.get("/api/recipes/")

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["count"], 1)
        self.assertEqual(response.data["results"][0]["id"], allowed.id)

    def test_confirmed_user_triggers_are_excluded(self):
        safe = create_recipe(name="Safe recipe")
        create_recipe(name="Recipe with milk", ingredients=["oats", "milk"])
        UserTrigger.objects.create(
            user=self.user,
            ingredient_name="milk",
            condition=UserTrigger.CONDITION_LACTOSE,
            confirmed=True,
        )
        self.client.force_authenticate(user=self.user)

        response = self.client.get("/api/recipes/")

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["count"], 1)
        self.assertEqual(response.data["results"][0]["id"], safe.id)

    def test_favorite_add_remove(self):
        recipe = create_recipe()
        self.client.force_authenticate(user=self.user)

        add_response = self.client.post(f"/api/recipes/{recipe.id}/favorite/")
        add_again_response = self.client.post(f"/api/recipes/{recipe.id}/favorite/")
        self.assertEqual(RecipeFavorite.objects.count(), 1)
        remove_response = self.client.delete(f"/api/recipes/{recipe.id}/favorite/")

        self.assertEqual(add_response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(add_again_response.status_code, status.HTTP_200_OK)
        self.assertEqual(RecipeFavorite.objects.count(), 0)
        self.assertEqual(remove_response.status_code, status.HTTP_204_NO_CONTENT)

    def test_favorites_filter(self):
        favorite = create_recipe(name="Favorite")
        create_recipe(name="Not Favorite")
        RecipeFavorite.objects.create(user=self.user, recipe=favorite)
        self.client.force_authenticate(user=self.user)

        response = self.client.get("/api/recipes/", {"favorites": "true"})

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(len(response.data["results"]), 1)
        self.assertEqual(response.data["results"][0]["id"], favorite.id)
        self.assertTrue(response.data["results"][0]["is_favorited"])

    def test_unauthorized_returns_401(self):
        response = self.client.get("/api/recipes/")
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertIn("error", response.data)

    def test_invalid_filters_return_400(self):
        self.client.force_authenticate(user=self.user)
        response = self.client.get("/api/recipes/", {"meal_type": "brunch"})
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(response.data["error"], "Invalid filters")
