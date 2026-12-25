import base64
from datetime import timedelta
from unittest.mock import MagicMock, patch

from django.core.cache import cache
from django.urls import reverse
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase
from rest_framework.throttling import ScopedRateThrottle

from apps.payments.constants import FREE_MONTHLY_SCAN_LIMIT
from apps.payments.models import Subscription
from apps.payments.services import activate_pro, get_subscription
from apps.scanner.models import ScanEntry
from apps.users.models import User

# Minimal valid JPEG bytes (magic header + padding) for tests that reach the service
_JPEG_MAGIC = bytes([0xFF, 0xD8, 0xFF, 0xE0]) + b"\x00" * 20
VALID_JPEG_B64 = base64.b64encode(_JPEG_MAGIC).decode()

_PNG_MAGIC = b"\x89PNG\r\n\x1a\n" + b"\x00" * 20
VALID_PNG_B64 = base64.b64encode(_PNG_MAGIC).decode()

MOCK_ENTRY_DATA = {
    "product_name": "Galletitas de Arroz",
    "verdict": ScanEntry.VERDICT_OK,
    "analysis_text": "NOMBRE: Galletitas de Arroz\nVEREDICTO: ok\nANÁLISIS:\nProducto apto.",
}

ANALYZE_URL = "/api/scanner/analyze/"
HISTORY_URL = "/api/scanner/history/"


def detail_url(pk):
    return reverse("scanner-history-detail", kwargs={"pk": pk})


def make_user(email, **kwargs):
    return User.objects.create_user(
        email=email,
        name=kwargs.pop("name", "Test User"),
        password="testpass123",
        **kwargs,
    )


def make_entry(user, **kwargs):
    return ScanEntry.objects.create(
        user=user,
        product_name=kwargs.get("product_name", "Test Product"),
        verdict=kwargs.get("verdict", ScanEntry.VERDICT_OK),
        analysis_text=kwargs.get("analysis_text", "Some analysis."),
    )


def mock_analyze(**kwargs):
    def _inner(*, user, image_base64, media_type="image/jpeg", idempotency_key=None):
        return ScanEntry.objects.create(
            user=user,
            product_name=MOCK_ENTRY_DATA["product_name"],
            verdict=MOCK_ENTRY_DATA["verdict"],
            analysis_text=MOCK_ENTRY_DATA["analysis_text"],
            idempotency_key=idempotency_key,
        )

    return _inner


VALID_PAYLOAD = {
    "image_base64": "aGVsbG8=",
    "media_type": "image/jpeg",
}

PATCH_TARGET = "apps.scanner.views.analyze_scan_image"


class ScannerViewTest(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user(
            email="scan@example.com",
            name="Scan User",
            password="testpass123",
        )

    @patch(PATCH_TARGET, side_effect=mock_analyze())
    def test_create_scan_entry_authenticated(self, mock_ai):
        self.client.force_authenticate(user=self.user)

        response = self.client.post(ANALYZE_URL, {"image_base64": "dGVzdC1pbWFnZQ=="})

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data["message"], "Scan analysis created.")
        self.assertEqual(
            response.data["data"]["product_name"], MOCK_ENTRY_DATA["product_name"]
        )
        self.assertEqual(ScanEntry.objects.count(), 1)
        self.assertEqual(ScanEntry.objects.first().user, self.user)

    def test_create_scan_entry_unauthenticated(self):
        response = self.client.post(ANALYZE_URL, {"image_base64": "dGVzdC1pbWFnZQ=="})

        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertEqual(ScanEntry.objects.count(), 0)

    def test_history_returns_user_scans(self):
        other_user = User.objects.create_user(
            email="other-scan@example.com",
            name="Other Scan User",
            password="testpass123",
        )
        older_scan = make_entry(
            self.user, product_name="Older Product", verdict=ScanEntry.VERDICT_OK
        )
        newer_scan = make_entry(
            self.user, product_name="Newer Product", verdict=ScanEntry.VERDICT_CAUTION
        )
        make_entry(other_user, product_name="Other Product")
        self.client.force_authenticate(user=self.user)

        response = self.client.get(HISTORY_URL)

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["count"], 2)
        results = response.data["results"]
        self.assertEqual(len(results), 2)
        self.assertEqual(results[0]["id"], newer_scan.id)
        self.assertEqual(results[1]["id"], older_scan.id)

    def test_history_includes_brand_and_macros(self):
        macros = {"serving": "30g", "kcal": 130.0, "protein_g": 2.5, "carbs_g": 28.0}
        ScanEntry.objects.create(
            user=self.user,
            product_name="Galletas de arroz",
            brand="Gallo",
            verdict=ScanEntry.VERDICT_CAUTION,
            analysis_text="…",
            macros=macros,
        )
        self.client.force_authenticate(user=self.user)

        response = self.client.get(HISTORY_URL)

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        row = response.data["results"][0]
        self.assertEqual(row["brand"], "Gallo")
        self.assertEqual(row["macros"], macros)


class MonthlyQuotaTests(APITestCase):
    """Free tier is capped per calendar month via Subscription.scans_used.

    The view's quota *check* reads that counter (the service is mocked here, so
    no real decrement happens); the real increment is covered in the service
    layer tests.
    """

    def setUp(self):
        self.user = make_user("ratelimit@test.com")
        self.client.force_authenticate(user=self.user)

    def _set_used(self, count, *, user=None):
        sub = get_subscription(user or self.user)
        sub.scans_used = count
        sub.scans_period_start = timezone.now().date().replace(day=1)
        sub.save()

    @patch(PATCH_TARGET, side_effect=mock_analyze())
    def test_below_monthly_limit_allows_new_scan(self, mock_ai):
        self._set_used(FREE_MONTHLY_SCAN_LIMIT - 1)
        response = self.client.post(ANALYZE_URL, VALID_PAYLOAD, format="json")
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)

    @patch(PATCH_TARGET, side_effect=mock_analyze())
    def test_at_monthly_limit_blocks_new_scan(self, mock_ai):
        self._set_used(FREE_MONTHLY_SCAN_LIMIT)
        response = self.client.post(ANALYZE_URL, VALID_PAYLOAD, format="json")
        self.assertEqual(response.status_code, status.HTTP_429_TOO_MANY_REQUESTS)
        self.assertEqual(response.data["error"], "Límite mensual alcanzado.")

    @patch(PATCH_TARGET, side_effect=mock_analyze())
    def test_pro_user_not_rate_limited(self, mock_ai):
        activate_pro(
            user=self.user,
            payment_method=Subscription.PAYMENT_STRIPE,
            external_subscription_id="sub_pro_scan",
        )
        self._set_used(FREE_MONTHLY_SCAN_LIMIT + 50)
        response = self.client.post(ANALYZE_URL, VALID_PAYLOAD, format="json")
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)

    @patch(PATCH_TARGET, side_effect=mock_analyze())
    def test_stale_period_resets_before_check(self, mock_ai):
        # Counter maxed out, but stamped to a previous month → lazy reset frees it.
        sub = get_subscription(self.user)
        sub.scans_used = FREE_MONTHLY_SCAN_LIMIT
        sub.scans_period_start = (timezone.now().date().replace(day=1)) - timedelta(
            days=40
        )
        sub.save()
        response = self.client.post(ANALYZE_URL, VALID_PAYLOAD, format="json")
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)


class AnalyzeThrottleTests(APITestCase):
    def setUp(self):
        cache.clear()
        self.addCleanup(cache.clear)

    @patch.dict(ScopedRateThrottle.THROTTLE_RATES, {"scan_analyze": "2/hour"})
    @patch(PATCH_TARGET, side_effect=mock_analyze())
    def test_scans_past_the_hourly_rate_return_429_per_user(self, mock_ai):
        self.client.force_authenticate(user=make_user("throttle@test.com"))
        codes = [
            self.client.post(ANALYZE_URL, VALID_PAYLOAD, format="json").status_code
            for _ in range(3)
        ]
        self.assertEqual(codes, [201, 201, 429])
        self.assertEqual(mock_ai.call_count, 2)
        self.assertEqual(self.client.get(HISTORY_URL).status_code, 200)

        self.client.force_authenticate(user=make_user("throttle2@test.com"))
        response = self.client.post(ANALYZE_URL, VALID_PAYLOAD, format="json")
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)


class AnalyzeValidationTests(APITestCase):
    def setUp(self):
        self.user = make_user("analyze@test.com")
        self.client.force_authenticate(user=self.user)

    def test_invalid_media_type_returns_400(self):
        payload = {**VALID_PAYLOAD, "media_type": "image/gif"}
        response = self.client.post(ANALYZE_URL, payload, format="json")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_missing_image_base64_returns_400(self):
        response = self.client.post(
            ANALYZE_URL, {"media_type": "image/jpeg"}, format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    @patch(PATCH_TARGET, side_effect=Exception("API down"))
    def test_service_exception_returns_503(self, mock_ai):
        response = self.client.post(ANALYZE_URL, VALID_PAYLOAD, format="json")
        self.assertEqual(response.status_code, status.HTTP_503_SERVICE_UNAVAILABLE)


class HistoryPaginationTests(APITestCase):
    def setUp(self):
        self.user = make_user("pagination@test.com")
        self.client.force_authenticate(user=self.user)

    def test_pagination_returns_ten_of_fifteen(self):
        for i in range(15):
            make_entry(self.user, product_name=f"Product {i}")
        response = self.client.get(HISTORY_URL)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["count"], 15)
        self.assertEqual(len(response.data["results"]), 10)

    def test_unauthenticated_history_returns_401(self):
        response = self.client.get(HISTORY_URL)
        # client is authenticated in setUp — use a fresh client
        from rest_framework.test import APIClient

        anon = APIClient()
        response = anon.get(HISTORY_URL)
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)


class DetailTests(APITestCase):
    def setUp(self):
        self.user = make_user("detail@test.com")
        self.other = make_user("detail_other@test.com")
        self.entry = make_entry(self.user)

    def test_get_own_entry_returns_200(self):
        self.client.force_authenticate(user=self.user)
        response = self.client.get(detail_url(self.entry.pk))
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["data"]["id"], self.entry.pk)

    def test_get_other_users_entry_returns_403(self):
        self.client.force_authenticate(user=self.other)
        response = self.client.get(detail_url(self.entry.pk))
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_delete_own_entry_returns_204(self):
        self.client.force_authenticate(user=self.user)
        response = self.client.delete(detail_url(self.entry.pk))
        self.assertEqual(response.status_code, status.HTTP_204_NO_CONTENT)
        self.assertFalse(ScanEntry.objects.filter(pk=self.entry.pk).exists())

    def test_delete_other_users_entry_returns_403(self):
        self.client.force_authenticate(user=self.other)
        response = self.client.delete(detail_url(self.entry.pk))
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        self.assertTrue(ScanEntry.objects.filter(pk=self.entry.pk).exists())

    def test_get_nonexistent_entry_returns_404(self):
        self.client.force_authenticate(user=self.user)
        response = self.client.get(detail_url(99999))
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)


def mock_analyze_with_risk(**kwargs):
    def _inner(*, user, image_base64, media_type="image/jpeg", idempotency_key=None):
        return ScanEntry.objects.create(
            user=user,
            product_name="Galletitas Sin TACC",
            verdict=ScanEntry.VERDICT_CAUTION,
            risk_level=ScanEntry.RISK_TRACE,
            cross_contamination_warning=True,
            triggered_conditions=["celiac"],
            hidden_ingredients=["maltodextrina"],
            analysis_text="Puede contener trazas de gluten por contaminación cruzada.",
            idempotency_key=idempotency_key,
        )

    return _inner


class RiskLevelTests(APITestCase):
    def setUp(self):
        self.user = make_user("risk@test.com", is_celiaca=True)
        self.client.force_authenticate(user=self.user)

    @patch(PATCH_TARGET, side_effect=mock_analyze_with_risk())
    def test_risk_fields_present_in_response(self, mock_ai):
        response = self.client.post(ANALYZE_URL, VALID_PAYLOAD, format="json")
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        data = response.data["data"]
        self.assertIn("risk_level", data)
        self.assertIn("cross_contamination_warning", data)
        self.assertIn("triggered_conditions", data)
        self.assertIn("hidden_ingredients", data)

    @patch(PATCH_TARGET, side_effect=mock_analyze_with_risk())
    def test_risk_fields_have_correct_values(self, mock_ai):
        response = self.client.post(ANALYZE_URL, VALID_PAYLOAD, format="json")
        data = response.data["data"]
        self.assertEqual(data["risk_level"], ScanEntry.RISK_TRACE)
        self.assertTrue(data["cross_contamination_warning"])
        self.assertEqual(data["triggered_conditions"], ["celiac"])
        self.assertEqual(data["hidden_ingredients"], ["maltodextrina"])

    def test_verdict_synced_trace_risk_maps_to_caution(self):
        entry = ScanEntry.objects.create(
            user=self.user,
            product_name="Test",
            verdict=ScanEntry.VERDICT_CAUTION,
            risk_level=ScanEntry.RISK_TRACE,
            analysis_text="test",
        )
        self.assertEqual(entry.verdict, ScanEntry.VERDICT_CAUTION)
        self.assertEqual(
            ScanEntry.RISK_TO_VERDICT[entry.risk_level], ScanEntry.VERDICT_CAUTION
        )

    def test_verdict_synced_contains_maps_to_no(self):
        entry = ScanEntry.objects.create(
            user=self.user,
            product_name="Test",
            verdict=ScanEntry.VERDICT_NO,
            risk_level=ScanEntry.RISK_CONTAINS,
            analysis_text="test",
        )
        self.assertEqual(
            ScanEntry.RISK_TO_VERDICT[entry.risk_level], ScanEntry.VERDICT_NO
        )

    def test_parser_extracts_all_fields_from_raw_text(self):
        from unittest.mock import MagicMock

        raw = (
            "NOMBRE: Yogurt Natural\n"
            "VEREDICTO: trace_risk\n"
            "RIESGO_TRAZAS: sí\n"
            "CONDICIONES_AFECTADAS: celiac, lactose\n"
            "INGREDIENTES_PROBLEMA: suero de leche, almidón modificado\n"
            "RAZON: Contiene suero de leche. Riesgo de trazas de gluten."
        )
        mock_message = MagicMock()
        mock_message.content = [MagicMock(text=raw)]
        mock_message.usage.input_tokens = 100
        mock_message.usage.output_tokens = 50
        mock_client = MagicMock()
        mock_client.messages.create.return_value = mock_message

        with patch(
            "apps.scanner.services.anthropic.Anthropic", return_value=mock_client
        ):
            from apps.scanner.services import analyze_scan_image

            entry = analyze_scan_image(
                user=self.user,
                image_base64=VALID_JPEG_B64,
                media_type="image/jpeg",
            )

        self.assertEqual(entry.product_name, "Yogurt Natural")
        self.assertEqual(entry.risk_level, ScanEntry.RISK_TRACE)
        self.assertEqual(entry.verdict, ScanEntry.VERDICT_CAUTION)
        self.assertTrue(entry.cross_contamination_warning)
        self.assertIn("celiac", entry.triggered_conditions)
        self.assertIn("lactose", entry.triggered_conditions)
        self.assertIn("suero de leche", entry.hidden_ingredients)
        self.assertIn("almidón modificado", entry.hidden_ingredients)
        self.assertIn("Contiene suero de leche", entry.analysis_text)

    def test_analysis_requests_the_current_scan_model(self):
        mock_message = MagicMock()
        mock_message.content = [MagicMock(text="NOMBRE: Yogurt\nVEREDICTO: safe")]
        mock_message.usage.input_tokens = 1
        mock_message.usage.output_tokens = 1
        mock_client = MagicMock()
        mock_client.messages.create.return_value = mock_message

        with patch(
            "apps.scanner.services.anthropic.Anthropic", return_value=mock_client
        ):
            from apps.scanner.services import analyze_scan_image

            analyze_scan_image(
                user=self.user,
                image_base64=VALID_JPEG_B64,
                media_type="image/jpeg",
            )

        model = mock_client.messages.create.call_args.kwargs["model"]
        self.assertEqual(model, "claude-sonnet-5-5")


class TriggerIntegrationTests(APITestCase):
    """
    Verify that confirmed UserTriggers force risk_level=contains regardless
    of what Claude returns, as long as the trigger ingredient appears in the
    raw response text.
    """

    def setUp(self):
        from apps.users.models import UserTrigger

        self.user = make_user("triggerint@test.com")
        UserTrigger.objects.create(
            user=self.user, ingredient_name="maltodextrina", condition="celiac"
        )
        self.client.force_authenticate(user=self.user)

    def _mock_anthropic(self, raw_text):
        from unittest.mock import MagicMock

        msg = MagicMock()
        msg.content = [MagicMock(text=raw_text)]
        msg.usage.input_tokens = 100
        msg.usage.output_tokens = 50
        client = MagicMock()
        client.messages.create.return_value = msg
        return client

    def test_trigger_overrides_safe_to_contains(self):
        raw = (
            "NOMBRE: Galletitas\n"
            "VEREDICTO: safe\n"
            "RIESGO_TRAZAS: no\n"
            "CONDICIONES_AFECTADAS: ninguna\n"
            "INGREDIENTES_PROBLEMA: ninguno\n"
            "RAZON: Producto con maltodextrina pero parece apto."
        )
        with patch(
            "apps.scanner.services.anthropic.Anthropic",
            return_value=self._mock_anthropic(raw),
        ):
            from apps.scanner.services import analyze_scan_image

            entry = analyze_scan_image(user=self.user, image_base64=VALID_JPEG_B64)

        self.assertEqual(entry.risk_level, ScanEntry.RISK_CONTAINS)
        self.assertEqual(entry.verdict, ScanEntry.VERDICT_NO)

    def test_trigger_added_to_hidden_ingredients_when_missing(self):
        raw = (
            "NOMBRE: Galletitas\n"
            "VEREDICTO: safe\n"
            "RIESGO_TRAZAS: no\n"
            "CONDICIONES_AFECTADAS: ninguna\n"
            "INGREDIENTES_PROBLEMA: ninguno\n"
            "RAZON: Contiene maltodextrina de maíz."
        )
        with patch(
            "apps.scanner.services.anthropic.Anthropic",
            return_value=self._mock_anthropic(raw),
        ):
            from apps.scanner.services import analyze_scan_image

            entry = analyze_scan_image(user=self.user, image_base64=VALID_JPEG_B64)

        self.assertIn("maltodextrina", entry.hidden_ingredients)

    def test_no_trigger_match_leaves_risk_unchanged(self):
        raw = (
            "NOMBRE: Agua Mineral\n"
            "VEREDICTO: safe\n"
            "RIESGO_TRAZAS: no\n"
            "CONDICIONES_AFECTADAS: ninguna\n"
            "INGREDIENTES_PROBLEMA: ninguno\n"
            "RAZON: Solo contiene agua."
        )
        with patch(
            "apps.scanner.services.anthropic.Anthropic",
            return_value=self._mock_anthropic(raw),
        ):
            from apps.scanner.services import analyze_scan_image

            entry = analyze_scan_image(user=self.user, image_base64=VALID_JPEG_B64)

        self.assertEqual(entry.risk_level, ScanEntry.RISK_SAFE)
        self.assertEqual(entry.verdict, ScanEntry.VERDICT_OK)


# ---------------------------------------------------------------------------
# Image validation tests
# ---------------------------------------------------------------------------


class ImageValidationTests(APITestCase):
    def setUp(self):
        self.user = make_user("imgval@test.com")
        self.client.force_authenticate(user=self.user)

    def test_oversized_image_returns_400(self):
        # 5MB + 1 byte, with valid JPEG magic so it passes magic check but fails size check
        big_bytes = bytes([0xFF, 0xD8, 0xFF, 0xE0]) + b"\x00" * (5 * 1024 * 1024)
        big_b64 = base64.b64encode(big_bytes).decode()
        response = self.client.post(
            ANALYZE_URL,
            {"image_base64": big_b64, "media_type": "image/jpeg"},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("5MB", response.data["detail"])

    def test_invalid_magic_bytes_jpeg_returns_400(self):
        # Valid base64 but content is not a JPEG
        bad_b64 = base64.b64encode(b"not-an-image-at-all").decode()
        response = self.client.post(
            ANALYZE_URL,
            {"image_base64": bad_b64, "media_type": "image/jpeg"},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_invalid_magic_bytes_png_returns_400(self):
        bad_b64 = base64.b64encode(b"\xff\xd8\xff" + b"\x00" * 20).decode()
        response = self.client.post(
            ANALYZE_URL,
            {"image_base64": bad_b64, "media_type": "image/png"},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_invalid_base64_encoding_returns_400(self):
        response = self.client.post(
            ANALYZE_URL,
            {"image_base64": "not-valid-base64!!!", "media_type": "image/jpeg"},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_valid_jpeg_passes_validation_and_reaches_service(self):
        # Service is mocked — we just verify validation lets it through
        with patch(PATCH_TARGET, side_effect=mock_analyze()):
            response = self.client.post(
                ANALYZE_URL,
                {"image_base64": VALID_JPEG_B64, "media_type": "image/jpeg"},
                format="json",
            )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)

    def test_valid_png_passes_validation(self):
        with patch(PATCH_TARGET, side_effect=mock_analyze()):
            response = self.client.post(
                ANALYZE_URL,
                {"image_base64": VALID_PNG_B64, "media_type": "image/png"},
                format="json",
            )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)


# ---------------------------------------------------------------------------
# Anthropic fallback tests
# ---------------------------------------------------------------------------


class AnthropicFallbackTests(APITestCase):
    """When Anthropic raises any exception, service returns verdict=unknown — never 500."""

    def setUp(self):
        self.user = make_user("fallback@test.com")
        self.client.force_authenticate(user=self.user)

    def _post_valid_image(self):
        return self.client.post(
            ANALYZE_URL,
            {"image_base64": VALID_JPEG_B64, "media_type": "image/jpeg"},
            format="json",
        )

    def test_anthropic_timeout_returns_201_with_unknown_verdict(self):
        with patch("apps.scanner.services.anthropic.Anthropic") as mock_cls:
            mock_cls.return_value.messages.create.side_effect = Exception(
                "Read timeout"
            )
            response = self._post_valid_image()

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data["data"]["verdict"], ScanEntry.VERDICT_UNKNOWN)

    def test_anthropic_error_analysis_text_is_fallback_message(self):
        with patch("apps.scanner.services.anthropic.Anthropic") as mock_cls:
            mock_cls.return_value.messages.create.side_effect = Exception(
                "API unavailable"
            )
            response = self._post_valid_image()

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertIn("no disponible", response.data["data"]["analysis_text"])

    def test_anthropic_error_creates_scan_entry_in_db(self):
        with patch("apps.scanner.services.anthropic.Anthropic") as mock_cls:
            mock_cls.return_value.messages.create.side_effect = Exception(
                "Network error"
            )
            self._post_valid_image()

        entry = ScanEntry.objects.filter(user=self.user).first()
        self.assertIsNotNone(entry)
        self.assertEqual(entry.verdict, ScanEntry.VERDICT_UNKNOWN)
        self.assertIsNone(entry.tokens_used)

    def test_anthropic_error_risk_level_is_unknown(self):
        with patch("apps.scanner.services.anthropic.Anthropic") as mock_cls:
            mock_cls.return_value.messages.create.side_effect = Exception("503")
            response = self._post_valid_image()

        self.assertEqual(response.data["data"]["risk_level"], ScanEntry.RISK_UNKNOWN)

    def test_tokens_used_stored_on_success(self):
        raw = (
            "NOMBRE: Yogurt\n"
            "VEREDICTO: safe\n"
            "RIESGO_TRAZAS: no\n"
            "CONDICIONES_AFECTADAS: ninguna\n"
            "INGREDIENTES_PROBLEMA: ninguno\n"
            "RAZON: Producto apto."
        )
        mock_msg = MagicMock()
        mock_msg.content = [MagicMock(text=raw)]
        mock_msg.usage.input_tokens = 150
        mock_msg.usage.output_tokens = 80

        with patch("apps.scanner.services.anthropic.Anthropic") as mock_cls:
            mock_cls.return_value.messages.create.return_value = mock_msg
            response = self.client.post(
                ANALYZE_URL,
                {"image_base64": VALID_JPEG_B64, "media_type": "image/jpeg"},
                format="json",
            )

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        entry = ScanEntry.objects.filter(user=self.user).first()
        self.assertEqual(entry.tokens_used, 230)
