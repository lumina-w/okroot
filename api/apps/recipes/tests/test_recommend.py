from rest_framework import status
from rest_framework.test import APITestCase

from apps.recipes.models import Recipe, RecipeFavorite
from apps.users.models import User

RECOMMEND_URL = "/api/recipes/recommend/"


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
        "carbs_g": "20.0",
        "fat_g": "15.0",
        "fiber_g": "8.0",
        "is_sin_tacc": True,
        "is_sin_lactosa": True,
        "is_sin_azucar": True,
        "is_bajo_ig": True,
        "ingredients": ["pollo", "arroz", "espinacas"],
        "steps": ["Cocinar.", "Servir."],
        "is_published": True,
    }
    base.update(overrides)
    return Recipe.objects.create(**base)


class RecommendAuthTests(APITestCase):
    def test_unauthenticated_returns_401(self):
        response = self.client.get(RECOMMEND_URL)
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)


class RecommendBasicTests(APITestCase):
    def setUp(self):
        self.user = make_user("rec@test.com")
        self.client.force_authenticate(user=self.user)

    def test_empty_catalog_returns_empty_list(self):
        response = self.client.get(RECOMMEND_URL)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["data"], [])

    def test_returns_at_most_five(self):
        for i in range(8):
            make_recipe(name=f"R{i}", protein_g=f"{30 + i}.0")
        response = self.client.get(RECOMMEND_URL)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(len(response.data["data"]), 5)

    def test_limit_param_respected(self):
        for i in range(6):
            make_recipe(name=f"R{i}")
        response = self.client.get(RECOMMEND_URL, {"limit": 3})
        self.assertEqual(len(response.data["data"]), 3)

    def test_ordered_by_protein_desc(self):
        make_recipe(name="Low", protein_g="30.0")
        make_recipe(name="High", protein_g="55.0")
        make_recipe(name="Mid", protein_g="42.0")
        response = self.client.get(RECOMMEND_URL)
        names = [r["name"] for r in response.data["data"]]
        self.assertEqual(names, ["High", "Mid", "Low"])

    def test_response_has_nested_macros_and_dietary(self):
        make_recipe(name="Solo", protein_g="40.0", carbs_g="20.0")
        response = self.client.get(RECOMMEND_URL)
        item = response.data["data"][0]
        self.assertIn("macros", item)
        self.assertEqual(
            set(item["macros"].keys()),
            {"calories", "protein_g", "carbs_g", "fat_g", "fiber_g"},
        )
        self.assertEqual(item["macros"]["protein_g"], 40.0)
        self.assertIn("dietary", item)
        self.assertIn("is_sin_tacc", item["dietary"])
        self.assertIn("prep_time_min", item)
        self.assertIn("is_favorited", item)

    def test_is_favorited_reflected(self):
        recipe = make_recipe(name="Fav")
        RecipeFavorite.objects.create(user=self.user, recipe=recipe)
        response = self.client.get(RECOMMEND_URL)
        self.assertTrue(response.data["data"][0]["is_favorited"])


class RecommendRestrictionTests(APITestCase):
    def setUp(self):
        self.user = make_user("recrestr@test.com")
        self.client.force_authenticate(user=self.user)

    def test_single_restriction_filters_celiac(self):
        make_recipe(name="SinTACC", is_sin_tacc=True)
        make_recipe(name="ConTACC", is_sin_tacc=False)
        response = self.client.get(RECOMMEND_URL, {"restrictions": "celiaco"})
        names = [r["name"] for r in response.data["data"]]
        self.assertIn("SinTACC", names)
        self.assertNotIn("ConTACC", names)

    def test_accented_restriction_token_accepted(self):
        make_recipe(name="SinTACC", is_sin_tacc=True)
        make_recipe(name="ConTACC", is_sin_tacc=False)
        response = self.client.get(RECOMMEND_URL, {"restrictions": "celíaco"})
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        names = [r["name"] for r in response.data["data"]]
        self.assertNotIn("ConTACC", names)

    def test_multiple_restrictions_and_logic(self):
        make_recipe(name="Ambas", is_sin_tacc=True, is_sin_azucar=True)
        make_recipe(name="SoloTACC", is_sin_tacc=True, is_sin_azucar=False)
        make_recipe(name="SoloAzucar", is_sin_tacc=False, is_sin_azucar=True)
        response = self.client.get(RECOMMEND_URL, {"restrictions": "celiaco,diabetico"})
        names = [r["name"] for r in response.data["data"]]
        self.assertEqual(names, ["Ambas"])

    def test_lactose_restriction(self):
        make_recipe(name="SinLactosa", is_sin_lactosa=True)
        make_recipe(name="ConLactosa", is_sin_lactosa=False)
        response = self.client.get(
            RECOMMEND_URL, {"restrictions": "intolerante_lactosa"}
        )
        names = [r["name"] for r in response.data["data"]]
        self.assertIn("SinLactosa", names)
        self.assertNotIn("ConLactosa", names)

    def test_invalid_restriction_returns_400(self):
        response = self.client.get(RECOMMEND_URL, {"restrictions": "vegano"})
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)


class RecommendMacroTests(APITestCase):
    def setUp(self):
        self.user = make_user("recmacro@test.com")
        self.client.force_authenticate(user=self.user)

    def test_high_protein_keeps_carbs_below_30(self):
        make_recipe(name="LowCarb", carbs_g="29.0")
        make_recipe(name="HighCarb", carbs_g="35.0")
        response = self.client.get(RECOMMEND_URL, {"macros": "high_protein"})
        names = [r["name"] for r in response.data["data"]]
        self.assertIn("LowCarb", names)
        self.assertNotIn("HighCarb", names)

    def test_high_protein_boundary_30_excluded(self):
        make_recipe(name="Exactly30", carbs_g="30.0")
        response = self.client.get(RECOMMEND_URL, {"macros": "high_protein"})
        self.assertEqual(response.data["data"], [])

    def test_high_fiber_filter(self):
        make_recipe(name="HighFiber", fiber_g="9.0")
        make_recipe(name="LowFiber", fiber_g="2.0")
        response = self.client.get(RECOMMEND_URL, {"macros": "high_fiber"})
        names = [r["name"] for r in response.data["data"]]
        self.assertIn("HighFiber", names)
        self.assertNotIn("LowFiber", names)

    def test_invalid_macro_returns_400(self):
        response = self.client.get(RECOMMEND_URL, {"macros": "keto"})
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)


class RecommendDifficultyAndMealTests(APITestCase):
    def setUp(self):
        self.user = make_user("recdiff@test.com")
        self.client.force_authenticate(user=self.user)

    def test_difficulty_filter(self):
        make_recipe(name="Facil", difficulty="easy")
        make_recipe(name="Media", difficulty="medium")
        response = self.client.get(RECOMMEND_URL, {"difficulty": "easy"})
        names = [r["name"] for r in response.data["data"]]
        self.assertIn("Facil", names)
        self.assertNotIn("Media", names)

    def test_meal_type_filter(self):
        make_recipe(name="Almuerzo", meal_type="lunch")
        make_recipe(name="Cena", meal_type="dinner")
        response = self.client.get(RECOMMEND_URL, {"meal_type": "lunch"})
        names = [r["name"] for r in response.data["data"]]
        self.assertIn("Almuerzo", names)
        self.assertNotIn("Cena", names)

    def test_invalid_difficulty_returns_400(self):
        response = self.client.get(RECOMMEND_URL, {"difficulty": "impossible"})
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_combined_filters(self):
        make_recipe(
            name="Match",
            difficulty="easy",
            meal_type="lunch",
            carbs_g="20.0",
            is_sin_tacc=True,
        )
        make_recipe(
            name="WrongCarbs",
            difficulty="easy",
            meal_type="lunch",
            carbs_g="40.0",
            is_sin_tacc=True,
        )
        response = self.client.get(
            RECOMMEND_URL,
            {"restrictions": "celiaco", "macros": "high_protein", "difficulty": "easy"},
        )
        names = [r["name"] for r in response.data["data"]]
        self.assertEqual(names, ["Match"])


class RecommendUserConditionTests(APITestCase):
    def test_celiac_user_never_gets_gluten_recipes(self):
        user = make_user("recceliac@test.com", is_celiaca=True)
        make_recipe(name="SinTACC", is_sin_tacc=True)
        make_recipe(name="ConTACC", is_sin_tacc=False)
        self.client.force_authenticate(user=user)
        response = self.client.get(RECOMMEND_URL)
        names = [r["name"] for r in response.data["data"]]
        self.assertIn("SinTACC", names)
        self.assertNotIn("ConTACC", names)
