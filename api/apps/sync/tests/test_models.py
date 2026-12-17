import uuid

from django.db.utils import IntegrityError
from django.test import TestCase

from apps.sync.models import PendingOperation
from apps.users.models import User


class PendingOperationModelTest(TestCase):
    def setUp(self):
        self.user = User.objects.create_user(
            email="op@test.com", name="Op User", password="pass1234"
        )

    def test_unique_idempotency_key(self):
        key = uuid.uuid4()
        PendingOperation.objects.create(
            user=self.user,
            idempotency_key=key,
            operation_type=PendingOperation.OP_MEAL,
            endpoint="/api/diary/entries/",
            status=PendingOperation.STATUS_SYNCED,
        )
        with self.assertRaises(IntegrityError):
            PendingOperation.objects.create(
                user=self.user,
                idempotency_key=key,
                operation_type=PendingOperation.OP_SCAN,
                endpoint="/api/scanner/analyze/",
                status=PendingOperation.STATUS_FAILED,
            )

    def test_str_includes_status(self):
        op = PendingOperation.objects.create(
            user=self.user,
            idempotency_key=uuid.uuid4(),
            operation_type=PendingOperation.OP_FAVORITE,
            endpoint="/api/recipes/1/favorite/",
            status=PendingOperation.STATUS_SYNCED,
        )
        self.assertIn("synced", str(op))
        self.assertIn("favorite", str(op))
