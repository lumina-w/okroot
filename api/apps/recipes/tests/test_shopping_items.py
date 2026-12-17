import uuid

from rest_framework import status
from rest_framework.test import APITestCase

from apps.recipes.models import ShoppingListItem
from apps.users.models import User

ITEMS_URL = "/api/recipes/shopping-list/items/"


def make_user(email="shop@test.com", **kwargs):
    return User.objects.create_user(
        email=email,
        name=kwargs.pop("name", "Shop User"),
        password="testpass123",
        **kwargs,
    )


def item_payload(**overrides):
    payload = {
        "name": "Quinoa",
        "quantity": "2.00",
        "unit": "kg",
        "category": ShoppingListItem.CATEGORY_GRANOS,
        "is_rotative": True,
        "rotation_index": 1,
        "idempotency_key": str(uuid.uuid4()),
    }
    payload.update(overrides)
    return payload


class ShoppingListItemAuthTests(APITestCase):
    def test_list_requires_auth(self):
        response = self.client.get(ITEMS_URL)
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_create_requires_auth(self):
        response = self.client.post(ITEMS_URL, item_payload(), format="json")
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)


class ShoppingListItemCreateTests(APITestCase):
    def setUp(self):
        self.user = make_user()
        self.client.force_authenticate(user=self.user)

    def test_create_happy_path(self):
        payload = item_payload()
        response = self.client.post(ITEMS_URL, payload, format="json")

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(ShoppingListItem.objects.count(), 1)
        item = ShoppingListItem.objects.get()
        self.assertEqual(item.user, self.user)
        self.assertEqual(item.name, "Quinoa")
        self.assertTrue(item.is_rotative)
        self.assertEqual(item.rotation_index, 1)
        self.assertFalse(item.bought)
        self.assertEqual(str(item.idempotency_key), payload["idempotency_key"])
        self.assertEqual(response.data["data"]["id"], item.pk)

    def test_create_is_idempotent(self):
        payload = item_payload()
        first = self.client.post(ITEMS_URL, payload, format="json")
        second = self.client.post(ITEMS_URL, payload, format="json")

        self.assertEqual(first.status_code, status.HTTP_201_CREATED)
        self.assertEqual(second.status_code, status.HTTP_201_CREATED)
        self.assertEqual(ShoppingListItem.objects.count(), 1)
        self.assertEqual(first.data["data"]["id"], second.data["data"]["id"])

    def test_create_rejects_non_positive_quantity(self):
        for bad in ("0", "-1.5"):
            response = self.client.post(
                ITEMS_URL, item_payload(quantity=bad), format="json"
            )
            self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(ShoppingListItem.objects.count(), 0)

    def test_create_rejects_invalid_category(self):
        response = self.client.post(
            ITEMS_URL, item_payload(category="lacteo"), format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(ShoppingListItem.objects.count(), 0)


class ShoppingListItemListTests(APITestCase):
    def setUp(self):
        self.user = make_user()
        self.client.force_authenticate(user=self.user)

    def test_list_returns_only_own_items(self):
        ShoppingListItem.objects.create(
            user=self.user,
            name="Pollo",
            quantity="1.00",
            unit="kg",
            category=ShoppingListItem.CATEGORY_PROTEINAS,
            idempotency_key=uuid.uuid4(),
        )
        other = make_user("other@test.com")
        ShoppingListItem.objects.create(
            user=other,
            name="Leche",
            quantity="1.00",
            unit="l",
            category=ShoppingListItem.CATEGORY_LACTEOS,
            idempotency_key=uuid.uuid4(),
        )

        response = self.client.get(ITEMS_URL)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        items = response.data["data"]["items"]
        self.assertEqual(len(items), 1)
        self.assertEqual(items[0]["name"], "Pollo")


class ShoppingListItemUpdateTests(APITestCase):
    def setUp(self):
        self.user = make_user()
        self.client.force_authenticate(user=self.user)
        self.item = ShoppingListItem.objects.create(
            user=self.user,
            name="Arroz",
            quantity="1.00",
            unit="kg",
            category=ShoppingListItem.CATEGORY_GRANOS,
            idempotency_key=uuid.uuid4(),
        )

    def _detail_url(self, pk):
        return f"{ITEMS_URL}{pk}/"

    def test_partial_update_applies_present_fields(self):
        response = self.client.patch(
            self._detail_url(self.item.pk),
            {"bought": True, "quantity": "3.50"},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.item.refresh_from_db()
        self.assertTrue(self.item.bought)
        self.assertEqual(str(self.item.quantity), "3.50")
        self.assertEqual(self.item.name, "Arroz")  # untouched

    def test_update_rejects_non_positive_quantity(self):
        response = self.client.patch(
            self._detail_url(self.item.pk), {"quantity": "0"}, format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_cannot_update_other_users_item(self):
        other = make_user("other@test.com")
        other_item = ShoppingListItem.objects.create(
            user=other,
            name="Secreto",
            quantity="1.00",
            unit="u",
            category=ShoppingListItem.CATEGORY_OTROS,
            idempotency_key=uuid.uuid4(),
        )
        response = self.client.patch(
            self._detail_url(other_item.pk), {"bought": True}, format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)
        other_item.refresh_from_db()
        self.assertFalse(other_item.bought)


class ShoppingListItemDeleteTests(APITestCase):
    def setUp(self):
        self.user = make_user()
        self.client.force_authenticate(user=self.user)

    def _detail_url(self, pk):
        return f"{ITEMS_URL}{pk}/"

    def test_delete_hard_removes_item(self):
        item = ShoppingListItem.objects.create(
            user=self.user,
            name="Tomate",
            quantity="6.00",
            unit="u",
            category=ShoppingListItem.CATEGORY_VERDURAS,
            idempotency_key=uuid.uuid4(),
        )
        response = self.client.delete(self._detail_url(item.pk))
        self.assertEqual(response.status_code, status.HTTP_204_NO_CONTENT)
        self.assertFalse(ShoppingListItem.objects.filter(pk=item.pk).exists())

    def test_delete_is_idempotent_on_missing_item(self):
        response = self.client.delete(self._detail_url(99999))
        self.assertEqual(response.status_code, status.HTTP_204_NO_CONTENT)

    def test_cannot_delete_other_users_item(self):
        other = make_user("other@test.com")
        other_item = ShoppingListItem.objects.create(
            user=other,
            name="Secreto",
            quantity="1.00",
            unit="u",
            category=ShoppingListItem.CATEGORY_OTROS,
            idempotency_key=uuid.uuid4(),
        )
        response = self.client.delete(self._detail_url(other_item.pk))
        # Idempotent delete still 204s, but the other user's row survives.
        self.assertEqual(response.status_code, status.HTTP_204_NO_CONTENT)
        self.assertTrue(ShoppingListItem.objects.filter(pk=other_item.pk).exists())
