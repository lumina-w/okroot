import uuid

from rest_framework import status
from rest_framework.test import APITestCase

from apps.recipes.models import ShoppingListItem
from apps.sync.models import PendingOperation
from apps.users.models import User

BATCH_URL = "/api/sync/batch/"


def make_user(email="shop-sync@test.com", **kwargs):
    return User.objects.create_user(
        email=email,
        name=kwargs.pop("name", "Shop Sync User"),
        password="testpass123",
        **kwargs,
    )


def shopping_op(op, *, item_key, backend_id=None, **fields):
    payload = {"op": op, "idempotency_key": str(item_key), "backend_id": backend_id}
    payload.update(fields)
    return {
        "type": "shopping",
        "endpoint": "/api/recipes/shopping-list/items/",
        "payload": payload,
        "idempotency_key": str(uuid.uuid4()),  # op-level key
    }


def create_fields(**overrides):
    fields = {
        "name": "Quinoa",
        "quantity": "2.00",
        "unit": "kg",
        "category": ShoppingListItem.CATEGORY_GRANOS,
        "is_rotative": True,
        "rotation_index": 1,
    }
    fields.update(overrides)
    return fields


class BatchShoppingCreateTests(APITestCase):
    def setUp(self):
        self.user = make_user()
        self.client.force_authenticate(user=self.user)

    def test_create_persists_item_and_returns_pk(self):
        item_key = uuid.uuid4()
        op = shopping_op("create", item_key=item_key, **create_fields())
        response = self.client.post(BATCH_URL, {"operations": [op]}, format="json")

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        data = response.data["data"]
        self.assertEqual(len(data["synced"]), 1)
        self.assertEqual(data["failed"], [])
        self.assertEqual(ShoppingListItem.objects.count(), 1)
        item = ShoppingListItem.objects.get()
        self.assertEqual(item.idempotency_key, item_key)
        # backend_id is the pk so the front can store it.
        self.assertEqual(data["synced"][0]["result"]["id"], item.pk)
        log = PendingOperation.objects.get(idempotency_key=op["idempotency_key"])
        self.assertEqual(log.operation_type, PendingOperation.OP_SHOPPING)
        self.assertEqual(log.status, PendingOperation.STATUS_SYNCED)

    def test_create_is_idempotent_on_item_key(self):
        item_key = uuid.uuid4()
        op1 = shopping_op("create", item_key=item_key, **create_fields())
        op2 = shopping_op("create", item_key=item_key, **create_fields())

        self.client.post(BATCH_URL, {"operations": [op1]}, format="json")
        self.client.post(BATCH_URL, {"operations": [op2]}, format="json")

        self.assertEqual(ShoppingListItem.objects.count(), 1)


class BatchShoppingUpdateTests(APITestCase):
    def setUp(self):
        self.user = make_user()
        self.client.force_authenticate(user=self.user)
        self.item_key = uuid.uuid4()
        self.item = ShoppingListItem.objects.create(
            user=self.user,
            name="Arroz",
            quantity="1.00",
            unit="kg",
            category=ShoppingListItem.CATEGORY_GRANOS,
            idempotency_key=self.item_key,
        )

    def test_update_by_backend_id(self):
        op = shopping_op(
            "update", item_key=self.item_key, backend_id=self.item.pk, bought=True
        )
        response = self.client.post(BATCH_URL, {"operations": [op]}, format="json")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(len(response.data["data"]["synced"]), 1)
        self.item.refresh_from_db()
        self.assertTrue(self.item.bought)

    def test_update_falls_back_to_item_key_when_backend_id_null(self):
        op = shopping_op(
            "update", item_key=self.item_key, backend_id=None, quantity="5.00"
        )
        response = self.client.post(BATCH_URL, {"operations": [op]}, format="json")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.item.refresh_from_db()
        self.assertEqual(str(self.item.quantity), "5.00")

    def test_update_missing_item_recorded_as_failed(self):
        op = shopping_op("update", item_key=uuid.uuid4(), backend_id=99999, bought=True)
        response = self.client.post(BATCH_URL, {"operations": [op]}, format="json")
        self.assertEqual(len(response.data["data"]["failed"]), 1)


class BatchShoppingDeleteTests(APITestCase):
    def setUp(self):
        self.user = make_user()
        self.client.force_authenticate(user=self.user)

    def test_delete_hard_removes_item(self):
        item_key = uuid.uuid4()
        item = ShoppingListItem.objects.create(
            user=self.user,
            name="Tomate",
            quantity="6.00",
            unit="u",
            category=ShoppingListItem.CATEGORY_VERDURAS,
            idempotency_key=item_key,
        )
        op = shopping_op("delete", item_key=item_key, backend_id=item.pk)
        response = self.client.post(BATCH_URL, {"operations": [op]}, format="json")

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(len(response.data["data"]["synced"]), 1)
        self.assertFalse(ShoppingListItem.objects.filter(pk=item.pk).exists())

    def test_delete_missing_item_is_idempotent_ok(self):
        op = shopping_op("delete", item_key=uuid.uuid4(), backend_id=99999)
        response = self.client.post(BATCH_URL, {"operations": [op]}, format="json")

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        # Idempotent: not in failed, never a 404.
        self.assertEqual(response.data["data"]["failed"], [])
        self.assertEqual(len(response.data["data"]["synced"]), 1)


class BatchShoppingIsolationTests(APITestCase):
    def setUp(self):
        self.user = make_user()
        self.other = make_user("other-shop@test.com")
        self.client.force_authenticate(user=self.user)

    def test_cannot_delete_other_users_item(self):
        item_key = uuid.uuid4()
        other_item = ShoppingListItem.objects.create(
            user=self.other,
            name="Secreto",
            quantity="1.00",
            unit="u",
            category=ShoppingListItem.CATEGORY_OTROS,
            idempotency_key=item_key,
        )
        op = shopping_op("delete", item_key=item_key, backend_id=other_item.pk)
        response = self.client.post(BATCH_URL, {"operations": [op]}, format="json")

        # Scoped to request.user: idempotent OK, other user's row survives.
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertTrue(ShoppingListItem.objects.filter(pk=other_item.pk).exists())


class BatchShoppingUnsupportedOpTests(APITestCase):
    def setUp(self):
        self.user = make_user()
        self.client.force_authenticate(user=self.user)

    def test_unknown_inner_op_recorded_as_failed_not_5xx(self):
        op = shopping_op("frobnicate", item_key=uuid.uuid4())
        response = self.client.post(BATCH_URL, {"operations": [op]}, format="json")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(len(response.data["data"]["failed"]), 1)

    def test_shopping_type_is_supported(self):
        """Regression: type='shopping' must not hit 'Unsupported operation type'."""
        op = shopping_op("create", item_key=uuid.uuid4(), **create_fields())
        response = self.client.post(BATCH_URL, {"operations": [op]}, format="json")
        synced = response.data["data"]["synced"]
        self.assertEqual(len(synced), 1)
