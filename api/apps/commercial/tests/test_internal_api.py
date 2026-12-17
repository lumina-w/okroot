import base64
import hashlib
import json
from datetime import timedelta
from pathlib import Path

from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey
from django.conf import settings
from django.core.cache import cache
from django.core.management import call_command
from django.test import TestCase
from django.utils import timezone

from apps.commercial.models import (
    AccountKey,
    ActivityDaily,
    CommercialEvent,
    CommercialTombstone,
    InternalAccessLog,
)
from apps.commercial.services.activity import reporting_today, snapshot_day
from apps.commercial.tests.signing import internal_settings, make_token, signed_client
from apps.payments.models import Subscription
from apps.scanner.models import ScanEntry
from apps.users.models import User
from apps.users.services import cancel_account_deletion, purge_deleted_accounts

BASE = "/internal/commercial/v1"
CONTRACT = Path(settings.BASE_DIR) / "contract" / "internal-commercial" / "v1"

FORBIDDEN_KEYS = {"email", "name", "password", "conditions", "health", "is_pro"}


def make_user(email: str = "ana@example.com") -> User:
    return User.objects.create_user(email=email, name="Ana", password="unused-pass-123")


class DisabledByDefaultTests(TestCase):
    def test_every_path_is_a_plain_404_when_off(self):
        for path in ("/meta", "/accounts", "/plans"):
            response = signed_client().get(f"{BASE}{path}")
            self.assertEqual(response.status_code, 404)
        self.assertFalse(InternalAccessLog.objects.exists())


@internal_settings()
class AuthenticationTests(TestCase):
    def setUp(self):
        cache.clear()

    def test_meta_with_a_valid_assertion(self):
        response = signed_client().get(f"{BASE}/meta")
        self.assertEqual(response.status_code, 200)
        body = response.json()
        self.assertEqual(body["product"], "okroot")
        self.assertEqual(
            body["capabilities"], ["accounts", "events", "activity", "profile"]
        )
        self.assertEqual(response["Cache-Control"], "no-store")
        self.assertTrue(response["X-Request-ID"])

    def test_missing_hop_header_is_refused(self):
        response = signed_client(hop=False).get(f"{BASE}/meta")
        self.assertEqual(response.status_code, 401)

    def test_missing_bearer_is_refused(self):
        client = signed_client()
        client.credentials(HTTP_X_OKROOT_INTERNAL_HOP="1")
        self.assertEqual(client.get(f"{BASE}/meta").status_code, 401)

    def test_replayed_jti_is_refused(self):
        token = make_token()
        self.assertEqual(signed_client(token).get(f"{BASE}/meta").status_code, 200)
        response = signed_client(token).get(f"{BASE}/meta")
        self.assertEqual(response.status_code, 401)

    def test_wrong_audience_and_issuer_are_refused(self):
        for claims in ({"aud": "mikairo:dev"}, {"iss": "someone-else"}):
            response = signed_client(make_token(**claims)).get(f"{BASE}/meta")
            self.assertEqual(response.status_code, 401, claims)

    def test_expired_token_is_refused(self):
        old = int((timezone.now() - timedelta(minutes=10)).timestamp())
        token = make_token(iat=old, exp=old + 60)
        self.assertEqual(signed_client(token).get(f"{BASE}/meta").status_code, 401)

    def test_unknown_key_is_refused_and_its_kid_is_logged(self):
        token = make_token(key=Ed25519PrivateKey.generate(), kid="retired-key-7")
        response = signed_client(token).get(f"{BASE}/meta")
        self.assertEqual(response.status_code, 401)
        self.assertEqual(response.json()["code"], "unknown_key")
        log = InternalAccessLog.objects.get()
        self.assertEqual(
            (log.kid, log.status, log.jti_hash), ("retired-key-7", 401, "")
        )

    def test_wrong_signature_for_a_known_kid_is_refused(self):
        token = make_token(key=Ed25519PrivateKey.generate())
        self.assertEqual(signed_client(token).get(f"{BASE}/meta").status_code, 401)

    def test_missing_scope_is_403(self):
        token = make_token(scope="commercial.meta:read")
        response = signed_client(token).get(f"{BASE}/accounts")
        self.assertEqual(response.status_code, 403)
        self.assertEqual(response.json()["code"], "insufficient_scope")

    def test_access_log_never_stores_the_token(self):
        token = make_token()
        signed_client(token).get(f"{BASE}/meta")
        log = InternalAccessLog.objects.get()
        self.assertEqual((log.kid, log.status), ("os-test-1", 200))
        self.assertNotIn(
            token, json.dumps(list(InternalAccessLog.objects.values()), default=str)
        )

    def test_billing_capabilities_are_not_supported(self):
        for path in ("/plans", "/subscriptions", "/payments"):
            response = signed_client().get(f"{BASE}{path}")
            self.assertEqual(response.status_code, 404, path)
            self.assertEqual(response.json()["code"], "capability_not_supported")

    def test_unknown_path_is_an_internal_problem(self):
        response = signed_client().get(f"{BASE}/nope")
        self.assertEqual(response.status_code, 404)
        self.assertEqual(response.json()["code"], "not_found")


@internal_settings()
class AccountTests(TestCase):
    def setUp(self):
        cache.clear()

    def test_new_user_gets_an_opaque_key_and_an_account_created_event(self):
        user = make_user()
        key = AccountKey.objects.get(user=user)
        self.assertNotEqual(str(key.account_id), str(user.pk))
        event = CommercialEvent.objects.get()
        self.assertEqual(
            (event.type, event.account_id), ("account.created", key.account_id)
        )

    def test_account_shape_is_allowlisted(self):
        user = make_user()
        key = user.commercial_key
        body = signed_client().get(f"{BASE}/accounts/{key.account_id}").json()
        self.assertEqual(body["id"], str(key.account_id))
        self.assertEqual(body["status"], "active")
        self.assertEqual(body["current_plan_code"], "free")
        self.assertEqual(body["current_subscription_status"], "free")
        self.assertEqual(body["members_count"], 1)
        self.assertFalse(FORBIDDEN_KEYS & set(body))
        self.assertNotIn(user.email, json.dumps(body))

    def test_unknown_or_malformed_account_is_404(self):
        for value in ("00000000-0000-4000-8000-000000000000", "12"):
            response = signed_client().get(f"{BASE}/accounts/{value}")
            self.assertEqual(response.status_code, 404)

    def test_list_paginates_by_cursor(self):
        for index in range(3):
            make_user(f"u{index}@example.com")
        first = signed_client().get(f"{BASE}/accounts", {"limit": 2}).json()
        self.assertEqual(len(first["data"]), 2)
        self.assertTrue(first["page"]["has_more"])
        second = (
            signed_client()
            .get(
                f"{BASE}/accounts", {"limit": 2, "cursor": first["page"]["next_cursor"]}
            )
            .json()
        )
        ids = [row["id"] for row in first["data"] + second["data"]]
        self.assertEqual(len(set(ids)), 3)
        self.assertFalse(second["page"]["has_more"])

    def test_bad_cursor_and_status_are_400(self):
        bad = base64.urlsafe_b64encode(b"nope").decode()
        self.assertEqual(
            signed_client().get(f"{BASE}/accounts", {"cursor": bad}).status_code, 400
        )
        self.assertEqual(
            signed_client().get(f"{BASE}/accounts", {"status": "x"}).status_code, 400
        )

    def test_pro_plan_shows_and_moves_updated_at(self):
        user = make_user()
        before = AccountKey.objects.get(user=user).updated_at
        subscription = Subscription.objects.get(user=user)
        subscription.plan = Subscription.PLAN_PRO
        subscription.current_period_end = timezone.now() + timedelta(days=30)
        subscription.save()
        key = AccountKey.objects.get(user=user)
        self.assertGreater(key.updated_at, before)
        body = signed_client().get(f"{BASE}/accounts/{key.account_id}").json()
        self.assertEqual(body["current_plan_code"], "pro")
        self.assertEqual(body["current_subscription_status"], "active")

    def test_deletion_request_then_cancel_emit_events(self):
        user = make_user()
        user.deletion_requested_at = timezone.now()
        user.save(update_fields=["deletion_requested_at"])
        cancel_account_deletion(user=user)
        types = list(CommercialEvent.objects.values_list("type", flat=True))
        self.assertEqual(
            types, ["account.created", "account.deleted", "account.updated"]
        )
        listed = signed_client().get(f"{BASE}/accounts").json()["data"]
        self.assertEqual([row["status"] for row in listed], ["active"])

    def test_deleted_accounts_are_hidden_unless_asked(self):
        user = make_user()
        user.deletion_requested_at = timezone.now()
        user.save(update_fields=["deletion_requested_at"])
        self.assertEqual(signed_client().get(f"{BASE}/accounts").json()["data"], [])
        rows = (
            signed_client()
            .get(f"{BASE}/accounts", {"include_deleted": "true"})
            .json()["data"]
        )
        self.assertEqual([row["status"] for row in rows], ["deleted"])

    def test_profile_edit_emits_nothing(self):
        user = make_user()
        user.name = "Otra"
        user.save()
        self.assertEqual(CommercialEvent.objects.count(), 1)

    def test_purge_leaves_a_tombstone_and_an_erased_event(self):
        user = make_user()
        account_id = user.commercial_key.account_id
        user.deletion_requested_at = timezone.now() - timedelta(days=365)
        user.save(update_fields=["deletion_requested_at"])
        self.assertEqual(purge_deleted_accounts(), 1)
        self.assertTrue(
            CommercialTombstone.objects.filter(account_id=account_id).exists()
        )
        last = CommercialEvent.objects.last()
        self.assertEqual((last.type, last.account_id), ("account.erased", account_id))
        body = signed_client().get(f"{BASE}/accounts/{account_id}").json()
        self.assertTrue(body["erased"])


@internal_settings()
class EventTests(TestCase):
    def setUp(self):
        cache.clear()

    def test_events_page_in_sequence_order(self):
        for index in range(3):
            make_user(f"e{index}@example.com")
        first = signed_client().get(f"{BASE}/events", {"limit": 2}).json()
        self.assertEqual(len(first["data"]), 2)
        rest = (
            signed_client()
            .get(f"{BASE}/events", {"after": first["page"]["next_cursor"]})
            .json()
        )
        sequences = [row["sequence"] for row in first["data"] + rest["data"]]
        self.assertEqual(sequences, sorted(sequences))
        self.assertEqual(len(sequences), 3)

    def test_unknown_event_type_is_400(self):
        response = signed_client().get(
            f"{BASE}/events", {"types": "subscription.created"}
        )
        self.assertEqual(response.status_code, 400)


@internal_settings()
class ActivityTests(TestCase):
    def setUp(self):
        cache.clear()

    def test_a_scan_makes_its_user_active_and_counts_for_the_scanner(self):
        user = make_user()
        ScanEntry.objects.create(
            user=user,
            product_name="Pan",
            verdict=ScanEntry.VERDICT_OK,
            analysis_text="ok",
        )
        row = snapshot_day(reporting_today())
        self.assertEqual(row.active_users_1d, 1)
        scanner = next(f for f in row.features if f["key"] == "scanner")
        self.assertEqual((scanner["events_1d"], scanner["active_accounts_30d"]), (1, 1))

    def test_activity_endpoint_serves_stored_days(self):
        make_user()
        row = snapshot_day()
        response = signed_client().get(
            f"{BASE}/activity/daily",
            {"from": row.date.isoformat(), "to": row.date.isoformat()},
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(len(response.json()["data"]), 1)

    def test_range_over_92_days_is_400(self):
        today = timezone.now().date()
        response = signed_client().get(
            f"{BASE}/activity/daily",
            {
                "from": (today - timedelta(days=120)).isoformat(),
                "to": today.isoformat(),
            },
        )
        self.assertEqual(response.status_code, 400)

    def test_daily_command_stores_a_day_and_prunes(self):
        call_command("commercial_daily", "--date", "2026-12-01", stdout=_Sink())
        self.assertTrue(ActivityDaily.objects.filter(date="2026-12-01").exists())


class _Sink:
    def write(self, *args, **kwargs):
        pass

    def flush(self):
        pass


@internal_settings()
class ProfileTests(TestCase):
    def setUp(self):
        cache.clear()

    def test_profile_is_served_from_the_catalog(self):
        response = signed_client().get(f"{BASE}/profile")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["product"], "okroot")


class ContractTests(TestCase):
    def test_vendored_contract_matches_its_checksum(self):
        expected = (CONTRACT / "SHA256SUMS").read_text().split()[0]
        actual = hashlib.sha256((CONTRACT / "openapi.yaml").read_bytes()).hexdigest()
        self.assertEqual(actual, expected)
