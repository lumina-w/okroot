import uuid
from unittest.mock import patch

from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase

from apps.diary.models import MealEntry
from apps.recipes.models import Recipe, RecipeFavorite
from apps.scanner.models import ScanEntry
from apps.sync.models import PendingOperation
from apps.users.models import User

BATCH_URL = "/api/sync/batch/"
SCANNER_URL = "/api/scanner/analyze/"
DIARY_URL = "/api/diary/entries/"


def make_user(email="sync@test.com", **kwargs):
    return User.objects.create_user(
        email=email,
        name=kwargs.pop("name", "Sync User"),
        password="testpass123",
        **kwargs,
    )


def make_recipe(name="Receta", **overrides):
    base = {
        "name": name,
        "description": "test",
        "meal_type": Recipe.MEAL_LUNCH,
        "prep_time_min": 15,
        "difficulty": Recipe.DIFFICULTY_EASY,
        "calories": 400,
        "protein_g": "40.0",
        "carbs_g": "40.0",
        "fat_g": "10.0",
        "fiber_g": "7.0",
        "ingredients": ["pollo"],
        "steps": ["cocinar"],
        "is_published": True,
    }
    base.update(overrides)
    return Recipe.objects.create(**base)


def fake_scan(**kwargs):
    """Bypass Anthropic — return a stub ScanEntry."""

    def _inner(*, user, image_base64, media_type="image/jpeg", idempotency_key=None):
        existing = (
            ScanEntry.objects.filter(user=user, idempotency_key=idempotency_key).first()
            if idempotency_key is not None
            else None
        )
        if existing is not None:
            return existing
        return ScanEntry.objects.create(
            user=user,
            product_name="Fake Product",
            verdict=ScanEntry.VERDICT_OK,
            analysis_text="ok",
            idempotency_key=idempotency_key,
            synced_at=timezone.now() if idempotency_key is not None else None,
        )

    return _inner


class BatchSyncAuthTests(APITestCase):
    def test_unauthenticated_returns_401(self):
        response = self.client.post(BATCH_URL, {"operations": []}, format="json")
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)


class BatchSyncValidationTests(APITestCase):
    def setUp(self):
        self.user = make_user()
        self.client.force_authenticate(user=self.user)

    def test_empty_operations_returns_400(self):
        response = self.client.post(BATCH_URL, {"operations": []}, format="json")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_missing_operations_key_returns_400(self):
        response = self.client.post(BATCH_URL, {}, format="json")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_unknown_op_type_returns_400_on_envelope(self):
        # Envelope-level enum validation rejects unknown types before dispatch.
        response = self.client.post(
            BATCH_URL,
            {
                "operations": [
                    {
                        "type": "bogus",
                        "endpoint": "/api/foo/",
                        "payload": {},
                        "idempotency_key": str(uuid.uuid4()),
                    }
                ]
            },
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)


class BatchSyncMealTests(APITestCase):
    def setUp(self):
        self.user = make_user("meal-sync@test.com")
        self.client.force_authenticate(user=self.user)

    def _meal_op(self, **overrides):
        op = {
            "type": "meal",
            "endpoint": "/api/diary/entries/",
            "payload": {
                "meal_type": "breakfast",
                "food_name": "Avena con frutas",
                "estimated_calories": 350,
            },
            "idempotency_key": str(uuid.uuid4()),
        }
        op.update(overrides)
        return op

    def test_single_meal_creates_entry(self):
        op = self._meal_op()
        response = self.client.post(BATCH_URL, {"operations": [op]}, format="json")

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        data = response.data["data"]
        self.assertEqual(len(data["synced"]), 1)
        self.assertEqual(data["failed"], [])
        self.assertEqual(MealEntry.objects.count(), 1)
        entry = MealEntry.objects.get()
        self.assertEqual(str(entry.idempotency_key), op["idempotency_key"])
        self.assertIsNotNone(entry.synced_at)

    def test_replay_same_idempotency_key_does_not_duplicate(self):
        op = self._meal_op()

        first = self.client.post(BATCH_URL, {"operations": [op]}, format="json")
        second = self.client.post(BATCH_URL, {"operations": [op]}, format="json")

        self.assertEqual(first.status_code, status.HTTP_200_OK)
        self.assertEqual(second.status_code, status.HTTP_200_OK)
        self.assertEqual(MealEntry.objects.count(), 1)
        # Both responses should reference the same entity id.
        first_id = first.data["data"]["synced"][0]["result"]["id"]
        second_id = second.data["data"]["synced"][0]["result"]["id"]
        self.assertEqual(first_id, second_id)

    def test_direct_endpoint_idempotency(self):
        """The /api/diary/entries/ POST also honours idempotency_key."""
        key = uuid.uuid4()
        payload = {
            "meal_type": "lunch",
            "food_name": "Ensalada",
            "idempotency_key": str(key),
        }
        first = self.client.post(DIARY_URL, payload, format="json")
        second = self.client.post(DIARY_URL, payload, format="json")
        self.assertEqual(first.status_code, status.HTTP_201_CREATED)
        self.assertEqual(second.status_code, status.HTTP_201_CREATED)
        self.assertEqual(MealEntry.objects.count(), 1)
        self.assertEqual(first.data["data"]["id"], second.data["data"]["id"])

    def test_invalid_meal_payload_recorded_as_failed(self):
        op = self._meal_op(payload={"meal_type": "breakfast"})  # missing food_name
        response = self.client.post(BATCH_URL, {"operations": [op]}, format="json")

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        data = response.data["data"]
        self.assertEqual(data["synced"], [])
        self.assertEqual(len(data["failed"]), 1)
        self.assertEqual(data["failed"][0]["idempotency_key"], op["idempotency_key"])
        self.assertEqual(MealEntry.objects.count(), 0)
        log = PendingOperation.objects.get(idempotency_key=op["idempotency_key"])
        self.assertEqual(log.status, PendingOperation.STATUS_FAILED)

    def test_mixed_valid_and_invalid_ops(self):
        good = self._meal_op()
        bad = self._meal_op(payload={"meal_type": "breakfast"})  # missing food_name
        response = self.client.post(
            BATCH_URL, {"operations": [good, bad]}, format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        data = response.data["data"]
        self.assertEqual(len(data["synced"]), 1)
        self.assertEqual(len(data["failed"]), 1)
        self.assertEqual(MealEntry.objects.count(), 1)

    def test_pending_operation_logged_on_success(self):
        op = self._meal_op()
        self.client.post(BATCH_URL, {"operations": [op]}, format="json")
        log = PendingOperation.objects.get(idempotency_key=op["idempotency_key"])
        self.assertEqual(log.status, PendingOperation.STATUS_SYNCED)
        self.assertEqual(log.operation_type, PendingOperation.OP_MEAL)
        self.assertIsNotNone(log.synced_at)


class BatchSyncFavoriteTests(APITestCase):
    def setUp(self):
        self.user = make_user("fav-sync@test.com")
        self.client.force_authenticate(user=self.user)
        self.recipe = make_recipe(name="Receta sync")

    def _favorite_op(self, **overrides):
        op = {
            "type": "favorite",
            "endpoint": f"/api/recipes/{self.recipe.pk}/favorite/",
            "payload": {"recipe_id": self.recipe.pk},
            "idempotency_key": str(uuid.uuid4()),
        }
        op.update(overrides)
        return op

    def test_creates_favorite(self):
        op = self._favorite_op()
        response = self.client.post(BATCH_URL, {"operations": [op]}, format="json")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(RecipeFavorite.objects.count(), 1)
        fav = RecipeFavorite.objects.get()
        self.assertEqual(str(fav.idempotency_key), op["idempotency_key"])

    def test_idempotent_replay(self):
        op = self._favorite_op()
        self.client.post(BATCH_URL, {"operations": [op]}, format="json")
        self.client.post(BATCH_URL, {"operations": [op]}, format="json")
        self.assertEqual(RecipeFavorite.objects.count(), 1)

    def test_unknown_recipe_recorded_as_failed(self):
        op = self._favorite_op(payload={"recipe_id": 99999})
        response = self.client.post(BATCH_URL, {"operations": [op]}, format="json")
        data = response.data["data"]
        self.assertEqual(len(data["failed"]), 1)
        self.assertEqual(RecipeFavorite.objects.count(), 0)


class BatchSyncScannerTests(APITestCase):
    def setUp(self):
        self.user = make_user("scan-sync@test.com")
        self.client.force_authenticate(user=self.user)

    def _scan_op(self, **overrides):
        # Valid JPEG magic bytes encoded as base64
        import base64

        magic = bytes([0xFF, 0xD8, 0xFF, 0xE0]) + b"\x00" * 20
        op = {
            "type": "scan",
            "endpoint": "/api/scanner/analyze/",
            "payload": {
                "image_base64": base64.b64encode(magic).decode(),
                "media_type": "image/jpeg",
            },
            "idempotency_key": str(uuid.uuid4()),
        }
        op.update(overrides)
        return op

    @patch("apps.sync.services.analyze_scan_image", side_effect=fake_scan())
    def test_scan_op_creates_entry(self, _mock):
        op = self._scan_op()
        response = self.client.post(BATCH_URL, {"operations": [op]}, format="json")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(ScanEntry.objects.count(), 1)
        entry = ScanEntry.objects.get()
        self.assertEqual(str(entry.idempotency_key), op["idempotency_key"])

    @patch("apps.sync.services.analyze_scan_image", side_effect=fake_scan())
    def test_scan_op_replay_idempotent(self, _mock):
        op = self._scan_op()
        self.client.post(BATCH_URL, {"operations": [op]}, format="json")
        self.client.post(BATCH_URL, {"operations": [op]}, format="json")
        self.assertEqual(ScanEntry.objects.count(), 1)


class BatchSyncFIFOTests(APITestCase):
    """Operations are processed in submission order."""

    def setUp(self):
        self.user = make_user("fifo-sync@test.com")
        self.client.force_authenticate(user=self.user)

    def test_meal_entries_processed_in_order(self):
        ops = [
            {
                "type": "meal",
                "endpoint": "/api/diary/entries/",
                "payload": {
                    "meal_type": "breakfast",
                    "food_name": f"Comida {i}",
                },
                "idempotency_key": str(uuid.uuid4()),
            }
            for i in range(3)
        ]
        response = self.client.post(BATCH_URL, {"operations": ops}, format="json")

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        synced = response.data["data"]["synced"]
        self.assertEqual([s["index"] for s in synced], [0, 1, 2])
        names = [s["result"]["food_name"] for s in synced]
        self.assertEqual(names, ["Comida 0", "Comida 1", "Comida 2"])


class IdempotencyAcrossEndpointsTests(APITestCase):
    """Replaying via batch after a direct POST returns the original entity."""

    def setUp(self):
        self.user = make_user("cross@test.com")
        self.client.force_authenticate(user=self.user)

    def test_direct_post_then_batch_replay_is_idempotent(self):
        key = uuid.uuid4()
        payload = {
            "meal_type": "snack",
            "food_name": "Banana",
            "idempotency_key": str(key),
        }
        direct = self.client.post(DIARY_URL, payload, format="json")
        self.assertEqual(direct.status_code, status.HTTP_201_CREATED)
        direct_id = direct.data["data"]["id"]

        batch_op = {
            "type": "meal",
            "endpoint": "/api/diary/entries/",
            "payload": {"meal_type": "snack", "food_name": "Banana"},
            "idempotency_key": str(key),
        }
        batch = self.client.post(BATCH_URL, {"operations": [batch_op]}, format="json")
        self.assertEqual(batch.status_code, status.HTTP_200_OK)
        self.assertEqual(batch.data["data"]["synced"][0]["result"]["id"], direct_id)
        self.assertEqual(MealEntry.objects.count(), 1)
