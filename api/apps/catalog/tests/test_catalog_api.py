import hashlib
from decimal import Decimal
from io import StringIO
from pathlib import Path

import yaml
from django.conf import settings
from django.core.cache import cache
from django.core.management import call_command
from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from apps.catalog.models import (
    CatalogChangeLog,
    CatalogFaq,
    CatalogFeature,
    CatalogPlan,
)
from apps.catalog.selectors.catalog import get_public_parameters
from apps.commercial.models import InternalAccessLog
from apps.commercial.tests.signing import internal_settings, make_token, signed_client
from apps.payments.constants import FREE_MONTHLY_SCAN_LIMIT

PUBLIC = "/api/v1/public"
INTERNAL = "/internal/catalog/v1"
CONTRACT = Path(settings.BASE_DIR) / "contract" / "catalog" / "v1"


def seed(**options) -> None:
    call_command("seed_catalog", stdout=StringIO(), **options)


class SeedTests(TestCase):
    def test_seed_is_idempotent(self):
        seed()
        counts = (CatalogFeature.objects.count(), CatalogPlan.objects.count())
        seed()
        self.assertEqual(
            (CatalogFeature.objects.count(), CatalogPlan.objects.count()), counts
        )
        self.assertEqual(counts, (6, 2))
        self.assertEqual(CatalogFaq.objects.count(), 6)

    @override_settings(PRO_PRICE_USD="6.50")
    def test_pro_is_active_at_the_price_stripe_charges(self):
        seed()
        pro = CatalogPlan.objects.get(code="pro")
        self.assertEqual(pro.status, "active")
        self.assertEqual(
            list(pro.prices.values_list("currency", "interval", "amount")),
            [("USD", "month", Decimal("6.50"))],
        )

    def test_plans_list_what_the_backend_gives_each_one(self):
        seed()
        features = {
            plan.code: set(plan.features.values_list("code", flat=True))
            for plan in CatalogPlan.objects.all()
        }
        self.assertIn("curated_recipes", features["free"])
        self.assertEqual(
            features["pro"] - features["free"], {"weekly_market", "foods_to_avoid"}
        )
        self.assertIsNone(CatalogPlan.objects.get(code="pro").limits[0]["value"])

    def test_only_sync_rewrites_an_edited_plan(self):
        seed()
        pro = CatalogPlan.objects.get(code="pro")
        pro.status = "draft"
        pro.save()
        pro.prices.update(amount=Decimal("9.99"))
        seed()
        pro.refresh_from_db()
        self.assertEqual(
            (pro.status, pro.prices.get().amount), ("draft", Decimal("9.99"))
        )
        seed(sync=True)
        pro.refresh_from_db()
        self.assertEqual(
            (pro.status, pro.prices.get().amount),
            ("active", Decimal(settings.PRO_PRICE_USD)),
        )

    def test_free_limit_is_the_one_the_app_enforces(self):
        seed()
        limit = CatalogPlan.objects.get(code="free").limits[0]
        self.assertEqual(limit["value"], FREE_MONTHLY_SCAN_LIMIT)

    def test_seed_writes_the_change_log(self):
        seed()
        self.assertTrue(CatalogChangeLog.objects.filter(actor_type="seed").exists())


class PublicCatalogTests(TestCase):
    def setUp(self):
        cache.clear()
        seed()
        self.client = APIClient()

    def test_public_reads_need_no_login(self):
        for path in ("/product", "/features", "/plans", "/faqs", "/parameters"):
            response = self.client.get(f"{PUBLIC}{path}")
            self.assertEqual(response.status_code, 200, path)
            self.assertIn("ETag", response)

    def test_public_plans_show_the_pro_price(self):
        plans = {
            plan["code"]: plan
            for plan in self.client.get(f"{PUBLIC}/plans").json()["items"]
        }
        self.assertEqual(set(plans), {"free", "pro"})
        self.assertEqual(
            plans["pro"]["prices"],
            [
                {
                    "currency": "USD",
                    "interval": "month",
                    "amount": f"{Decimal(settings.PRO_PRICE_USD):.2f}",
                    "launch_amount": None,
                }
            ],
        )

    def test_draft_plan_is_not_public(self):
        CatalogPlan.objects.filter(code="pro").update(status="draft")
        self.assertEqual(self.client.get(f"{PUBLIC}/plans/pro").status_code, 404)

    def test_lang_picks_one_locale(self):
        body = self.client.get(
            f"{PUBLIC}/features/label_scanner", {"lang": "en"}
        ).json()
        self.assertEqual(body["name"], "AI scanner")
        self.assertEqual(
            self.client.get(f"{PUBLIC}/product", {"lang": "fr"}).status_code, 400
        )

    def test_etag_answers_304(self):
        etag = self.client.get(f"{PUBLIC}/parameters")["ETag"]
        response = self.client.get(f"{PUBLIC}/parameters", HTTP_IF_NONE_MATCH=etag)
        self.assertEqual(response.status_code, 304)

    def test_parameters_match_the_app(self):
        body = self.client.get(f"{PUBLIC}/parameters").json()
        self.assertEqual(
            body["scanner"]["free_monthly_scan_limit"], FREE_MONTHLY_SCAN_LIMIT
        )
        self.assertEqual(body["billing"]["currency"], "USD")
        self.assertEqual(
            body["account"]["deletion_grace_days"],
            int(settings.ACCOUNT_DELETION_GRACE_DAYS),
        )


class InternalCatalogTests(TestCase):
    def setUp(self):
        cache.clear()
        seed()

    def test_off_by_default(self):
        self.assertEqual(signed_client().get(f"{INTERNAL}/product").status_code, 404)

    @internal_settings()
    def test_read_and_patch_a_feature(self):
        self.assertEqual(signed_client().get(f"{INTERNAL}/features").status_code, 200)
        response = signed_client().patch(
            f"{INTERNAL}/features/label_scanner",
            {"is_highlighted": False},
            format="json",
        )
        self.assertEqual(response.status_code, 200)
        self.assertFalse(
            CatalogFeature.objects.get(code="label_scanner").is_highlighted
        )
        self.assertTrue(
            CatalogChangeLog.objects.filter(
                actor_type="lumina_os", action="update"
            ).exists()
        )

    @internal_settings()
    def test_write_needs_the_write_scope(self):
        token = make_token(scope="catalog:read")
        response = signed_client(token).patch(
            f"{INTERNAL}/features/label_scanner",
            {"is_highlighted": False},
            format="json",
        )
        self.assertEqual(response.status_code, 403)

    @internal_settings()
    def test_unknown_key_is_logged_with_its_kid(self):
        from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey

        token = make_token(key=Ed25519PrivateKey.generate(), kid="old-catalog-key")
        self.assertEqual(
            signed_client(token).get(f"{INTERNAL}/product").status_code, 401
        )
        self.assertEqual(InternalAccessLog.objects.get().kid, "old-catalog-key")


class ContractTests(TestCase):
    def test_contract_matches_its_checksum(self):
        expected = (CONTRACT / "SHA256SUMS").read_text().split()[0]
        actual = hashlib.sha256((CONTRACT / "openapi.yaml").read_bytes()).hexdigest()
        self.assertEqual(actual, expected)

    def test_parameters_cover_the_contract_schema(self):
        schema = yaml.safe_load((CONTRACT / "openapi.yaml").read_text())["components"][
            "schemas"
        ]["PublicParameters"]
        body = get_public_parameters()
        self.assertEqual(set(schema["required"]), set(body))
        for name, part in schema["properties"].items():
            self.assertEqual(set(part["required"]), set(body[name]), name)
