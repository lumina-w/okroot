from django.db import IntegrityError
from django.test import TestCase
from rest_framework import status
from rest_framework.test import APITestCase

from apps.users.models import User, UserTrigger


class UserTriggerModelTest(TestCase):
    def setUp(self):
        self.user = User.objects.create_user(
            email="t@example.com",
            name="T",
            password="testpass123",
        )

    def test_create(self):
        trigger = UserTrigger.objects.create(
            user=self.user,
            ingredient_name="leche",
            condition="lactose",
        )
        self.assertTrue(trigger.confirmed)
        self.assertEqual(str(trigger), "t@example.com — leche (lactose)")

    def test_unique_together(self):
        UserTrigger.objects.create(
            user=self.user,
            ingredient_name="leche",
            condition="lactose",
        )
        with self.assertRaises(IntegrityError):
            UserTrigger.objects.create(
                user=self.user,
                ingredient_name="leche",
                condition="lactose",
            )


class UserTriggerListViewTest(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user(
            email="u@example.com",
            name="U",
            password="testpass123",
        )
        self.other = User.objects.create_user(
            email="o@example.com",
            name="O",
            password="testpass123",
        )
        UserTrigger.objects.create(
            user=self.user,
            ingredient_name="leche",
            condition="lactose",
        )
        UserTrigger.objects.create(
            user=self.other,
            ingredient_name="trigo",
            condition="celiac",
        )

    def test_list_unauthenticated(self):
        response = self.client.get("/api/auth/triggers/")
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_list_only_own(self):
        self.client.force_authenticate(user=self.user)
        response = self.client.get("/api/auth/triggers/")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        names = [t["ingredient_name"] for t in response.data["data"]]
        self.assertEqual(names, ["leche"])

    def test_create_happy_path(self):
        self.client.force_authenticate(user=self.user)
        response = self.client.post(
            "/api/auth/triggers/",
            {
                "ingredient_name": "maní",
                "condition": "lactose",
            },
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data["data"]["ingredient_name"], "maní")
        self.assertEqual(
            UserTrigger.objects.filter(user=self.user).count(),
            2,
        )

    def test_create_duplicate_returns_400(self):
        self.client.force_authenticate(user=self.user)
        response = self.client.post(
            "/api/auth/triggers/",
            {
                "ingredient_name": "leche",
                "condition": "lactose",
            },
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_create_missing_fields(self):
        self.client.force_authenticate(user=self.user)
        response = self.client.post(
            "/api/auth/triggers/",
            {
                "ingredient_name": "mani",
            },
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_create_invalid_condition(self):
        self.client.force_authenticate(user=self.user)
        response = self.client.post(
            "/api/auth/triggers/",
            {
                "ingredient_name": "mani",
                "condition": "allergy",
            },
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)


class UserTriggerDetailViewTest(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user(
            email="d@example.com",
            name="D",
            password="testpass123",
        )
        self.other = User.objects.create_user(
            email="od@example.com",
            name="OD",
            password="testpass123",
        )
        self.own = UserTrigger.objects.create(
            user=self.user,
            ingredient_name="leche",
            condition="lactose",
        )
        self.theirs = UserTrigger.objects.create(
            user=self.other,
            ingredient_name="trigo",
            condition="celiac",
        )

    def test_delete_own(self):
        self.client.force_authenticate(user=self.user)
        response = self.client.delete(f"/api/auth/triggers/{self.own.pk}/")
        self.assertEqual(response.status_code, status.HTTP_204_NO_CONTENT)
        self.assertFalse(UserTrigger.objects.filter(pk=self.own.pk).exists())

    def test_delete_others_returns_404(self):
        self.client.force_authenticate(user=self.user)
        response = self.client.delete(f"/api/auth/triggers/{self.theirs.pk}/")
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)
        self.assertTrue(UserTrigger.objects.filter(pk=self.theirs.pk).exists())

    def test_delete_unauthenticated(self):
        response = self.client.delete(f"/api/auth/triggers/{self.own.pk}/")
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)


class ProfileExposesPreferLocalTest(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user(
            email="pl@example.com",
            name="PL",
            password="testpass123",
        )
        self.client.force_authenticate(user=self.user)

    def test_me_includes_prefer_local_ingredients(self):
        response = self.client.get("/api/auth/me/")
        self.assertIn("prefer_local_ingredients", response.data["data"])
        self.assertFalse(response.data["data"]["prefer_local_ingredients"])

    def test_profile_patch_toggles_prefer_local(self):
        response = self.client.patch(
            "/api/auth/profile/",
            {"prefer_local_ingredients": True},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.user.refresh_from_db()
        self.assertTrue(self.user.prefer_local_ingredients)
