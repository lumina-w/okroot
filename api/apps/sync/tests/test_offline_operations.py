import uuid
from datetime import date

from rest_framework import status
from rest_framework.test import APITestCase

from apps.diary.models import DailyHealthLog, DayLog, MealEntry
from apps.market.models import MarketItem, WeeklyMarket
from apps.payments.models import Subscription
from apps.payments.services import activate_pro
from apps.recipes.models import Recipe, RecipeFavorite, ShoppingListItem
from apps.sync.models import PendingOperation
from apps.users.models import User

BATCH_URL = "/api/sync/batch/"
DAY = date(2026, 5, 12)


def operation(op_type, key=None, /, **payload):
    return {
        "type": op_type,
        "payload": payload,
        "idempotency_key": str(key or uuid.uuid4()),
    }


class OfflineOperationTestCase(APITestCase):
    def setUp(self):
        self.user = self._user("offline@test.com")
        self.other = self._user("other@test.com")
        self.client.force_authenticate(user=self.user)

    def _user(self, email):
        return User.objects.create_user(
            email=email, name="Offline", password="testpass123"
        )

    def sync(self, *operations):
        response = self.client.post(
            BATCH_URL, {"operations": list(operations)}, format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        return response.data["data"]

    def sync_ok(self, *operations):
        data = self.sync(*operations)
        self.assertEqual(data["failed"], [])
        return [item["result"] for item in data["synced"]]

    def assert_fails(self, op, text=""):
        data = self.sync(op)
        self.assertEqual(data["synced"], [])
        self.assertEqual(data["failed"][0]["idempotency_key"], op["idempotency_key"])
        self.assertNotEqual(data["failed"][0]["error"], "Internal error.")
        self.assertIn(text, data["failed"][0]["error"])
        log = PendingOperation.objects.get(idempotency_key=op["idempotency_key"])
        self.assertEqual(log.status, PendingOperation.STATUS_FAILED)


class MealOperationTests(OfflineOperationTestCase):
    def _entry(self, user=None, **fields):
        day_log, _ = DayLog.objects.get_or_create(user=user or self.user, date=DAY)
        defaults = {
            "meal_type": "lunch",
            "food_name": "Arroz",
            "estimated_calories": 200,
            "idempotency_key": uuid.uuid4(),
        }
        return MealEntry.objects.create(day_log=day_log, **{**defaults, **fields})

    def test_create_update_delete_in_one_batch(self):
        key = uuid.uuid4()
        created, updated, deleted = self.sync_ok(
            operation("meal", key, op="create", meal_type="lunch", food_name="Arroz"),
            operation(
                "meal", op="update", entry_idempotency_key=str(key), food_name="Quinoa"
            ),
            operation("meal", op="delete", entry_idempotency_key=str(key)),
        )
        self.assertEqual(created["food_name"], "Arroz")
        self.assertEqual(updated["id"], created["id"])
        self.assertEqual(updated["food_name"], "Quinoa")
        self.assertEqual(deleted, {"deleted": True, "id": created["id"]})
        self.assertFalse(MealEntry.objects.exists())

    def test_replaying_the_whole_batch_does_not_bring_the_meal_back(self):
        key = uuid.uuid4()
        batch = [
            operation("meal", key, meal_type="lunch", food_name="Arroz"),
            operation("meal", op="delete", entry_idempotency_key=str(key)),
        ]
        first = self.sync_ok(*batch)
        replay_create, replay_delete = self.sync_ok(*batch)
        self.assertEqual(replay_create, {"deleted": True, "id": first[0]["id"]})
        self.assertEqual(replay_delete, first[1])
        self.sync_ok(batch[0])
        self.assertFalse(MealEntry.objects.exists())

    def test_update_by_backend_id_changes_only_the_sent_fields(self):
        entry = self._entry()
        (result,) = self.sync_ok(
            operation(
                "meal",
                op="update",
                backend_id=entry.pk,
                food_name="Pasta",
                date="2026-05-13",
                idempotency_key=str(uuid.uuid4()),
            )
        )
        self.assertEqual(result["food_name"], "Pasta")
        self.assertEqual(result["date"], "2026-05-13")
        original_key = entry.idempotency_key
        entry.refresh_from_db()
        self.assertEqual(entry.estimated_calories, 200)
        self.assertEqual(entry.day_log.user, self.user)
        self.assertEqual(entry.idempotency_key, original_key)

    def test_unknown_backend_id_falls_back_to_the_entry_key(self):
        entry = self._entry()
        (result,) = self.sync_ok(
            operation(
                "meal",
                op="update",
                backend_id=-1,
                entry_idempotency_key=str(entry.idempotency_key),
                food_name="Pasta",
            )
        )
        self.assertEqual(result["id"], entry.pk)

    def test_replayed_update_does_not_undo_a_later_change(self):
        entry = self._entry()
        op = operation("meal", op="update", backend_id=entry.pk, food_name="Pasta")
        self.sync_ok(op)
        self.sync_ok(
            operation("meal", op="update", backend_id=entry.pk, food_name="Sopa")
        )
        (result,) = self.sync_ok(op)
        self.assertEqual(result["food_name"], "Sopa")
        entry.refresh_from_db()
        self.assertEqual(entry.food_name, "Sopa")

    def test_other_users_entry_counts_as_missing(self):
        entry = self._entry(user=self.other)
        for locator in (
            {"backend_id": entry.pk},
            {"entry_idempotency_key": str(entry.idempotency_key)},
        ):
            with self.subTest(locator=locator):
                self.assert_fails(
                    operation("meal", op="update", food_name="X", **locator),
                    "not found",
                )
                (result,) = self.sync_ok(operation("meal", op="delete", **locator))
                self.assertTrue(result["deleted"])
        entry.refresh_from_db()
        self.assertEqual(entry.food_name, "Arroz")

    def test_missing_entry(self):
        self.assert_fails(
            operation("meal", op="update", backend_id=99999, food_name="X"),
            "not found",
        )
        for backend_id in (99999, -5, 2**40):
            with self.subTest(backend_id=backend_id):
                self.assertEqual(
                    self.sync_ok(operation("meal", op="delete", backend_id=backend_id)),
                    [{"deleted": True, "id": backend_id}],
                )

    def test_invalid_payloads(self):
        entry = self._entry()
        for payload, text in (
            ({"op": "explode"}, "Unsupported op"),
            ({"op": ["update"]}, "Unsupported op"),
            ({"op": "update", "food_name": "X"}, "is required"),
            ({"op": "delete"}, "is required"),
            ({"op": "delete", "backend_id": "abc"}, "must be an integer"),
            ({"op": "delete", "entry_idempotency_key": "abc"}, "valid UUID"),
            ({"op": "update", "backend_id": entry.pk, "food_name": ""}, "food_name"),
            (
                {"op": "update", "backend_id": entry.pk, "meal_type": "brunch"},
                "meal_type",
            ),
        ):
            with self.subTest(payload=payload):
                self.assert_fails(operation("meal", **payload), text)
        entry.refresh_from_db()
        self.assertEqual(entry.food_name, "Arroz")

    def test_failed_operation_can_be_retried_with_the_same_key(self):
        entry = self._entry()
        op = operation("meal", op="update", backend_id=entry.pk, food_name="")
        self.assert_fails(op)
        op["payload"]["food_name"] = "Pasta"
        (result,) = self.sync_ok(op)
        self.assertEqual(result["food_name"], "Pasta")


class FavoriteOperationTests(OfflineOperationTestCase):
    def setUp(self):
        super().setUp()
        self.recipe = Recipe.objects.create(
            name="Receta",
            meal_type=Recipe.MEAL_LUNCH,
            prep_time_min=15,
            difficulty=Recipe.DIFFICULTY_EASY,
            calories=400,
            protein_g="40.0",
            carbs_g="40.0",
            fat_g="10.0",
            fiber_g="7.0",
            ingredients=["pollo"],
            steps=["cocinar"],
            is_published=True,
        )

    def _op(self, op, **payload):
        return operation("favorite", op=op, **{"recipe_id": self.recipe.pk, **payload})

    def test_add_then_remove(self):
        added, removed = self.sync_ok(self._op("add"), self._op("remove"))
        self.assertEqual(removed, {"deleted": True, "id": added["id"]})
        self.assertFalse(RecipeFavorite.objects.exists())

    def test_replayed_remove_keeps_a_later_favorite(self):
        remove = self._op("remove")
        self.sync_ok(self._op("add"), remove, self._op("add"))
        self.sync_ok(remove)
        self.assertEqual(RecipeFavorite.objects.filter(user=self.user).count(), 1)

    def test_replayed_add_does_not_restore_a_removed_favorite(self):
        add = self._op("add")
        self.sync_ok(add, self._op("remove"))
        (result,) = self.sync_ok(add)
        self.assertTrue(result["deleted"])
        self.assertFalse(RecipeFavorite.objects.exists())

    def test_remove_ignores_other_users_favorite_and_missing_recipes(self):
        RecipeFavorite.objects.create(user=self.other, recipe=self.recipe)
        results = self.sync_ok(self._op("remove"), self._op("remove", recipe_id=99999))
        self.assertEqual(results, [{"deleted": True, "id": None}] * 2)
        self.assertEqual(RecipeFavorite.objects.count(), 1)

    def test_remove_works_when_the_recipe_is_no_longer_available(self):
        self.sync_ok(self._op("add"))
        self.recipe.is_published = False
        self.recipe.save()
        self.sync_ok(self._op("remove"))
        self.assertFalse(RecipeFavorite.objects.exists())

    def test_invalid_payloads(self):
        self.assert_fails(self._op("toggle"), "Unsupported op")
        self.assert_fails(self._op("remove", recipe_id=None), "required")
        self.assert_fails(self._op("add", recipe_id="abc"), "must be an integer")


class HealthOperationTests(OfflineOperationTestCase):
    def test_creates_then_updates_the_same_day(self):
        first, second = self.sync_ok(
            operation(
                "health",
                date=str(DAY),
                skin_status="mild",
                glucose_mg_dl="110.5",
                energy_level=4,
                notes="Bien",
            ),
            operation("health", date=str(DAY), energy_level=2),
        )
        self.assertEqual(first["glucose_mg_dl"], "110.5")
        self.assertEqual(second["id"], first["id"])
        self.assertEqual(second["energy_level"], 2)
        self.assertEqual(second["skin_status"], "mild")

    def test_null_clears_every_field(self):
        DailyHealthLog.objects.create(
            user=self.user,
            date=DAY,
            skin_status="mild",
            glucose_mg_dl="110.5",
            energy_level=4,
            notes="Bien",
        )
        self.sync_ok(
            operation(
                "health",
                date=str(DAY),
                skin_status=None,
                glucose_mg_dl=None,
                energy_level=None,
                notes=None,
            )
        )
        log = DailyHealthLog.objects.get()
        self.assertEqual(
            (log.skin_status, log.glucose_mg_dl, log.energy_level, log.notes),
            (None, None, None, ""),
        )

    def test_replay_does_not_undo_a_later_change(self):
        op = operation("health", date=str(DAY), energy_level=1)
        self.sync_ok(op, operation("health", date=str(DAY), energy_level=5))
        (result,) = self.sync_ok(op)
        self.assertEqual(result["energy_level"], 5)

    def test_does_not_touch_other_users_log_of_the_day(self):
        theirs = DailyHealthLog.objects.create(
            user=self.other, date=DAY, energy_level=3
        )
        self.sync_ok(operation("health", date=str(DAY), energy_level=1))
        theirs.refresh_from_db()
        self.assertEqual(theirs.energy_level, 3)
        self.assertEqual(DailyHealthLog.objects.count(), 2)

    def test_invalid_payloads(self):
        self.assert_fails(operation("health", energy_level=3), "date is required")
        self.assert_fails(operation("health", date="ayer"), "date")
        self.assert_fails(
            operation("health", date=str(DAY), energy_level=9), "energy_level"
        )
        self.assertFalse(DailyHealthLog.objects.exists())


class MarketOperationTests(OfflineOperationTestCase):
    def setUp(self):
        super().setUp()
        activate_pro(
            user=self.user,
            payment_method="stripe",
            external_subscription_id="sub_market",
        )

    def test_free_account_fails_only_the_market_operation(self):
        item = self._item()
        Subscription.objects.filter(user=self.user).update(
            plan=Subscription.PLAN_FREE, status=Subscription.STATUS_EXPIRED
        )
        data = self.sync(
            operation("market", op="delete", backend_id=item.pk),
            operation("health", date=str(DAY), energy_level=3),
        )
        self.assertEqual(
            [(row["index"], row["error"]) for row in data["failed"]],
            [(0, "Función exclusiva de OKroot Pro.")],
        )
        self.assertEqual([row["index"] for row in data["synced"]], [1])
        self.assertTrue(MarketItem.objects.filter(pk=item.pk).exists())

    def _item(self, user=None):
        market, _ = WeeklyMarket.objects.get_or_create(
            user=user or self.user, week_start=date(2026, 5, 11)
        )
        return MarketItem.objects.create(market=market, name="Pollo", unit="kg")

    def test_update_then_delete(self):
        item = self._item()
        updated, deleted = self.sync_ok(
            operation(
                "market",
                op="update",
                backend_id=item.pk,
                is_purchased=True,
                quantity="2.50",
            ),
            operation("market", op="delete", backend_id=item.pk),
        )
        self.assertTrue(updated["is_purchased"])
        self.assertEqual(updated["quantity"], "2.50")
        self.assertEqual(updated["name"], "Pollo")
        self.assertEqual(deleted, {"deleted": True, "id": item.pk})
        self.assertFalse(MarketItem.objects.exists())

    def test_replay_does_not_undo_a_later_change(self):
        item = self._item()
        op = operation("market", op="update", backend_id=item.pk, is_purchased=True)
        self.sync_ok(
            op,
            operation("market", op="update", backend_id=item.pk, is_purchased=False),
        )
        (result,) = self.sync_ok(op)
        self.assertFalse(result["is_purchased"])

        delete = operation("market", op="delete", backend_id=item.pk)
        self.assertEqual(self.sync_ok(delete), self.sync_ok(delete))

    def test_other_users_and_missing_items_count_as_missing(self):
        theirs = self._item(user=self.other)
        for item_id in (theirs.pk, 99999):
            with self.subTest(item_id=item_id):
                self.assert_fails(
                    operation(
                        "market", op="update", backend_id=item_id, is_purchased=True
                    ),
                    "not found",
                )
                self.assertEqual(
                    self.sync_ok(operation("market", op="delete", backend_id=item_id)),
                    [{"deleted": True, "id": item_id}],
                )
        theirs.refresh_from_db()
        self.assertFalse(theirs.is_purchased)

    def test_invalid_payloads(self):
        item = self._item()
        self.assert_fails(operation("market", backend_id=item.pk), "Unsupported op")
        self.assert_fails(
            operation("market", op="create", name="Pan"), "Unsupported op"
        )
        self.assert_fails(operation("market", op="delete"), "required")
        self.assert_fails(
            operation("market", op="update", backend_id=item.pk, quantity="mucho"),
            "quantity",
        )


class IdempotencyLedgerTests(OfflineOperationTestCase):
    def test_invalid_operation_does_not_stop_the_others(self):
        data = self.sync(
            operation("meal", op="update", backend_id=99999),
            operation("health", date=str(DAY), energy_level=3),
            operation("market", op="nope"),
            operation("favorite", op="remove", recipe_id=1),
        )
        self.assertEqual([item["index"] for item in data["synced"]], [1, 3])
        self.assertEqual([item["index"] for item in data["failed"]], [0, 2])

    def test_key_of_another_user_is_rejected_and_their_record_kept(self):
        op = operation("health", date=str(DAY), energy_level=3)
        self.sync_ok(op)
        self.client.force_authenticate(user=self.other)
        data = self.sync(op)
        self.assertEqual(data["synced"], [])
        self.assertIn("already used", data["failed"][0]["error"])
        self.assertFalse(DailyHealthLog.objects.filter(user=self.other).exists())
        record = PendingOperation.objects.get(idempotency_key=op["idempotency_key"])
        self.assertEqual(record.user, self.user)
        self.assertEqual(record.status, PendingOperation.STATUS_SYNCED)

    def test_synced_key_reused_for_another_type_is_rejected(self):
        op = operation("health", date=str(DAY), energy_level=3)
        self.sync_ok(op)
        reused = operation("favorite", op["idempotency_key"], op="remove", recipe_id=1)
        self.assertIn("already used", self.sync(reused)["failed"][0]["error"])
        record = PendingOperation.objects.get(idempotency_key=op["idempotency_key"])
        self.assertEqual(record.operation_type, PendingOperation.OP_HEALTH)
        self.assertEqual(record.status, PendingOperation.STATUS_SYNCED)

    def test_replayed_shopping_create_does_not_restore_a_deleted_item(self):
        item_key = str(uuid.uuid4())
        create = operation(
            "shopping",
            op="create",
            idempotency_key=item_key,
            name="Quinoa",
            quantity="1.00",
            unit="kg",
            category=ShoppingListItem.CATEGORY_GRANOS,
        )
        self.sync_ok(
            create, operation("shopping", op="delete", idempotency_key=item_key)
        )
        self.sync_ok(create)
        self.assertFalse(ShoppingListItem.objects.exists())
