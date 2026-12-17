"""End-to-end integration tests for the trigger-aware scan pipeline.

These exercise the full ``POST /api/scanner/analyze/`` → ``ScanEntry``
persistence flow with the Anthropic SDK mocked at the
``anthropic.Anthropic`` class.
"""

import base64
from unittest.mock import MagicMock, patch
from uuid import uuid4

from django.test import override_settings
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase

from apps.payments.constants import FREE_MONTHLY_SCAN_LIMIT
from apps.payments.services import get_subscription
from apps.scanner.models import ScanEntry
from apps.scanner.services import _UNREADABLE_DEFAULT, _UNREADABLE_MESSAGES
from apps.users.models import User, UserTrigger

ANALYZE_URL = "/api/scanner/analyze/"

# Minimal valid JPEG bytes (magic header + padding) so image validation passes.
_JPEG_MAGIC = bytes([0xFF, 0xD8, 0xFF, 0xE0]) + b"\x00" * 20
VALID_JPEG_B64 = base64.b64encode(_JPEG_MAGIC).decode()


_PROMPT_TEMPLATE = (
    "NOMBRE: {product_name}\n"
    "VEREDICTO: {risk_level}\n"
    "RIESGO_TRAZAS: {trazas}\n"
    "CONDICIONES_AFECTADAS: {conditions}\n"
    "INGREDIENTES_PROBLEMA: {hidden}\n"
    "RAZON: {ingredients}"
)


def _claude_text(**overrides) -> str:
    """Plain-text Claude response in the exact format the parser expects."""
    payload = {
        "product_name": "Galletas",
        "risk_level": ScanEntry.RISK_SAFE,
        "trazas": "no",
        "conditions": "ninguna",
        "hidden": "ninguno",
        "ingredients": "harina de trigo, azúcar, aceite",
    }
    payload.update(overrides)

    # `conditions` and `hidden` may be passed as lists for convenience.
    if isinstance(payload["conditions"], list):
        payload["conditions"] = (
            ", ".join(payload["conditions"]) if payload["conditions"] else "ninguna"
        )
    if isinstance(payload["hidden"], list):
        payload["hidden"] = (
            ", ".join(payload["hidden"]) if payload["hidden"] else "ninguno"
        )

    return _PROMPT_TEMPLATE.format(**payload)


def _mock_anthropic_response(text: str) -> MagicMock:
    """Build a MagicMock matching the shape `analyze_scan_image` reads."""
    msg = MagicMock()
    msg.content = [MagicMock(text=text)]
    msg.usage.input_tokens = 100
    msg.usage.output_tokens = 50
    client = MagicMock()
    client.messages.create.return_value = msg
    return client


def _post_image(client, *, payload_overrides=None):
    body = {"image_base64": VALID_JPEG_B64, "media_type": "image/jpeg"}
    if payload_overrides:
        body.update(payload_overrides)
    return client.post(ANALYZE_URL, body, format="json")


@override_settings(ANTHROPIC_API_KEY="test-key")
class ScannerLayeredPipelineTest(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user(
            email="layer@example.com",
            name="Layer",
            password="testpass123",
        )
        self.client.force_authenticate(user=self.user)

    def test_risk_level_persisted_for_each_enum_value(self):
        for level in (
            ScanEntry.RISK_SAFE,
            ScanEntry.RISK_TRACE,
            ScanEntry.RISK_CONTAINS,
            ScanEntry.RISK_UNKNOWN,
        ):
            mock_client = _mock_anthropic_response(_claude_text(risk_level=level))
            with patch(
                "apps.scanner.services.anthropic.Anthropic", return_value=mock_client
            ):
                response = _post_image(self.client)
            self.assertEqual(response.status_code, status.HTTP_201_CREATED, level)
            scan = ScanEntry.objects.latest("created_at")
            self.assertEqual(scan.risk_level, level)

    def test_confirmed_trigger_forces_contains_even_if_llm_says_safe(self):
        UserTrigger.objects.create(
            user=self.user,
            ingredient_name="maltodextrina",
            condition="celiac",
        )
        # LLM mistakenly says safe; raw text mentions maltodextrina.
        text = _claude_text(
            risk_level=ScanEntry.RISK_SAFE,
            ingredients="azúcar, sal, maltodextrina, almidón",
        )
        mock_client = _mock_anthropic_response(text)
        with patch(
            "apps.scanner.services.anthropic.Anthropic", return_value=mock_client
        ):
            response = _post_image(self.client)

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        scan = ScanEntry.objects.latest("created_at")
        self.assertEqual(scan.risk_level, ScanEntry.RISK_CONTAINS)
        # The trigger ingredient is appended to hidden_ingredients by the
        # post-processing pass.
        self.assertIn("maltodextrina", scan.hidden_ingredients)

    def test_unconfirmed_trigger_does_not_override(self):
        UserTrigger.objects.create(
            user=self.user,
            ingredient_name="soja",
            condition="lactose",
            confirmed=False,
        )
        # personal_triggers only includes confirmed=True rows, so the LLM
        # verdict is the final answer.
        text = _claude_text(
            risk_level=ScanEntry.RISK_SAFE,
            ingredients="soja, agua",
        )
        mock_client = _mock_anthropic_response(text)
        with patch(
            "apps.scanner.services.anthropic.Anthropic", return_value=mock_client
        ):
            _post_image(self.client)

        scan = ScanEntry.objects.latest("created_at")
        self.assertEqual(scan.risk_level, ScanEntry.RISK_SAFE)
        self.assertEqual(scan.triggered_conditions, [])

    def test_cross_contamination_warning_persisted(self):
        text = _claude_text(trazas="sí")
        mock_client = _mock_anthropic_response(text)
        with patch(
            "apps.scanner.services.anthropic.Anthropic", return_value=mock_client
        ):
            response = _post_image(self.client)

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        scan = ScanEntry.objects.latest("created_at")
        self.assertTrue(scan.cross_contamination_warning)
        self.assertTrue(response.data["data"]["cross_contamination_warning"])

    def test_triggered_conditions_and_hidden_ingredients_persisted(self):
        text = _claude_text(
            risk_level=ScanEntry.RISK_CONTAINS,
            conditions=["celiac", "lactose"],
            hidden=["suero lácteo", "maltodextrina"],
        )
        mock_client = _mock_anthropic_response(text)
        with patch(
            "apps.scanner.services.anthropic.Anthropic", return_value=mock_client
        ):
            response = _post_image(self.client)

        scan = ScanEntry.objects.latest("created_at")
        self.assertEqual(scan.triggered_conditions, ["celiac", "lactose"])
        self.assertEqual(scan.hidden_ingredients, ["suero lácteo", "maltodextrina"])
        self.assertEqual(
            response.data["data"]["triggered_conditions"],
            ["celiac", "lactose"],
        )

    def test_triggered_conditions_dedup_when_post_process_matches(self):
        UserTrigger.objects.create(
            user=self.user,
            ingredient_name="leche",
            condition="lactose",
        )
        # LLM already flagged lactose; post-process must not append a
        # duplicate hidden_ingredients entry for "leche".
        text = _claude_text(
            risk_level=ScanEntry.RISK_CONTAINS,
            ingredients="leche, azúcar",
            conditions=["lactose"],
            hidden=["leche"],
        )
        mock_client = _mock_anthropic_response(text)
        with patch(
            "apps.scanner.services.anthropic.Anthropic", return_value=mock_client
        ):
            _post_image(self.client)

        scan = ScanEntry.objects.latest("created_at")
        self.assertEqual(scan.triggered_conditions, ["lactose"])
        # Only one "leche" entry — the post-process should not duplicate it.
        self.assertEqual([h.lower() for h in scan.hidden_ingredients].count("leche"), 1)


_TEXT_WITH_BRAND_MACROS = (
    "NOMBRE: Galletas de arroz\n"
    "MARCA: Gallo\n"
    "VEREDICTO: safe\n"
    "RIESGO_TRAZAS: no\n"
    "CONDICIONES_AFECTADAS: ninguna\n"
    "INGREDIENTES_PROBLEMA: ninguno\n"
    "COMPLEMENTOS_SUGERIDOS: ninguno\n"
    "MACROS: porcion=30g; kcal=130; proteina=2,5; carbos=28; grasa=1\n"
    "RAZON: Producto apto sin ingredientes problemáticos."
)


@override_settings(ANTHROPIC_API_KEY="test-key")
class ScannerBrandMacrosTest(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user(
            email="bm@example.com", name="BM", password="testpass123"
        )
        self.client.force_authenticate(user=self.user)

    def test_brand_and_macros_persisted_and_returned(self):
        mock_client = _mock_anthropic_response(_TEXT_WITH_BRAND_MACROS)
        with patch(
            "apps.scanner.services.anthropic.Anthropic", return_value=mock_client
        ):
            response = _post_image(self.client)

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        scan = ScanEntry.objects.latest("created_at")
        self.assertEqual(scan.brand, "Gallo")
        self.assertEqual(
            scan.macros,
            {
                "serving": "30g",
                "kcal": 130.0,
                "protein_g": 2.5,
                "carbs_g": 28.0,
                "fat_g": 1.0,
            },
        )
        self.assertEqual(response.data["data"]["brand"], "Gallo")
        self.assertEqual(response.data["data"]["macros"]["kcal"], 130.0)

    def test_missing_brand_macros_lines_default_gracefully(self):
        # The base template carries neither MARCA nor MACROS.
        mock_client = _mock_anthropic_response(_claude_text())
        with patch(
            "apps.scanner.services.anthropic.Anthropic", return_value=mock_client
        ):
            _post_image(self.client)

        scan = ScanEntry.objects.latest("created_at")
        self.assertEqual(scan.brand, "")
        self.assertIsNone(scan.macros)


@override_settings(ANTHROPIC_API_KEY="test-key")
class ScannerQuotaConsumptionTest(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user(
            email="quota@example.com", name="Quota", password="testpass123"
        )
        self.client.force_authenticate(user=self.user)

    def _post_ok(self, **overrides):
        mock_client = _mock_anthropic_response(_claude_text())
        with patch(
            "apps.scanner.services.anthropic.Anthropic", return_value=mock_client
        ):
            return _post_image(self.client, payload_overrides=overrides or None)

    def test_successful_scan_increments_usage(self):
        self._post_ok()
        self.assertEqual(get_subscription(self.user).scans_used, 1)

    def test_idempotency_replay_does_not_double_count(self):
        key = str(uuid4())
        self._post_ok(idempotency_key=key)
        self._post_ok(idempotency_key=key)
        self.assertEqual(ScanEntry.objects.filter(user=self.user).count(), 1)
        self.assertEqual(get_subscription(self.user).scans_used, 1)

    def test_api_failure_fallback_does_not_consume_quota(self):
        failing = MagicMock()
        failing.messages.create.side_effect = Exception("API down")
        with patch("apps.scanner.services.anthropic.Anthropic", return_value=failing):
            response = _post_image(self.client)

        # Fallback still yields a 201 with an 'unknown' entry, but no quota burn.
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data["data"]["verdict"], ScanEntry.VERDICT_UNKNOWN)
        self.assertEqual(get_subscription(self.user).scans_used, 0)

    def test_blocked_when_monthly_limit_reached(self):
        sub = get_subscription(self.user)
        sub.scans_used = FREE_MONTHLY_SCAN_LIMIT
        sub.scans_period_start = timezone.now().date().replace(day=1)
        sub.save()
        response = self._post_ok()
        self.assertEqual(response.status_code, status.HTTP_429_TOO_MANY_REQUESTS)
        # No new scan created.
        self.assertEqual(ScanEntry.objects.filter(user=self.user).count(), 0)


def _unreadable_text(motivo):
    return (
        "NOMBRE: Desconocido\n"
        "MARCA: desconocida\n"
        "VEREDICTO: unknown\n"
        "RIESGO_TRAZAS: no\n"
        "CONDICIONES_AFECTADAS: ninguna\n"
        "INGREDIENTES_PROBLEMA: ninguno\n"
        "COMPLEMENTOS_SUGERIDOS: ninguno\n"
        "MACROS: no_detectado\n"
        f"MOTIVO_ILEGIBLE: {motivo}\n"
        "RAZON: No se puede leer."
    )


@override_settings(ANTHROPIC_API_KEY="test-key")
class ScannerUnreadableReasonTest(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user(
            email="unread@example.com", name="Unread", password="testpass123"
        )
        self.client.force_authenticate(user=self.user)

    def _post_text(self, text):
        mock_client = _mock_anthropic_response(text)
        with patch(
            "apps.scanner.services.anthropic.Anthropic", return_value=mock_client
        ):
            return _post_image(self.client)

    def test_blurry_sets_reason_and_actionable_text(self):
        response = self._post_text(_unreadable_text("blurry"))
        scan = ScanEntry.objects.latest("created_at")
        self.assertEqual(scan.verdict, ScanEntry.VERDICT_UNKNOWN)
        self.assertEqual(scan.unreadable_reason, ScanEntry.UNREADABLE_BLURRY)
        self.assertEqual(
            scan.analysis_text, _UNREADABLE_MESSAGES[ScanEntry.UNREADABLE_BLURRY]
        )
        self.assertEqual(
            response.data["data"]["unreadable_reason"], ScanEntry.UNREADABLE_BLURRY
        )

    def test_each_enum_value_round_trips(self):
        for code in (
            ScanEntry.UNREADABLE_LOW_RESOLUTION,
            ScanEntry.UNREADABLE_POOR_LIGHTING,
            ScanEntry.UNREADABLE_GLARE,
            ScanEntry.UNREADABLE_CROPPED_TEXT,
            ScanEntry.UNREADABLE_NO_INGREDIENTS,
        ):
            self._post_text(_unreadable_text(code))
            scan = ScanEntry.objects.latest("created_at")
            self.assertEqual(scan.unreadable_reason, code, code)
            self.assertEqual(scan.analysis_text, _UNREADABLE_MESSAGES[code], code)

    def test_unknown_without_motivo_uses_default_message(self):
        self._post_text(_unreadable_text("ninguno"))
        scan = ScanEntry.objects.latest("created_at")
        self.assertEqual(scan.verdict, ScanEntry.VERDICT_UNKNOWN)
        self.assertIsNone(scan.unreadable_reason)
        self.assertEqual(scan.analysis_text, _UNREADABLE_DEFAULT)

    def test_invalid_motivo_falls_back_to_default(self):
        self._post_text(_unreadable_text("potato"))
        scan = ScanEntry.objects.latest("created_at")
        self.assertIsNone(scan.unreadable_reason)
        self.assertEqual(scan.analysis_text, _UNREADABLE_DEFAULT)

    def test_unknown_analysis_text_never_empty_or_desconocido(self):
        for motivo in ("blurry", "ninguno", "potato"):
            self._post_text(_unreadable_text(motivo))
            scan = ScanEntry.objects.latest("created_at")
            self.assertTrue(scan.analysis_text.strip(), motivo)
            self.assertNotEqual(
                scan.analysis_text.strip().lower(), "desconocido", motivo
            )

    def test_readable_verdict_clears_unreadable_reason(self):
        # Model wrongly emits a motivo on a readable, safe verdict → must drop it.
        text = (
            "NOMBRE: Galletas\n"
            "MARCA: Gallo\n"
            "VEREDICTO: safe\n"
            "RIESGO_TRAZAS: no\n"
            "CONDICIONES_AFECTADAS: ninguna\n"
            "INGREDIENTES_PROBLEMA: ninguno\n"
            "COMPLEMENTOS_SUGERIDOS: ninguno\n"
            "MACROS: no_detectado\n"
            "MOTIVO_ILEGIBLE: blurry\n"
            "RAZON: Producto apto."
        )
        self._post_text(text)
        scan = ScanEntry.objects.latest("created_at")
        self.assertEqual(scan.verdict, ScanEntry.VERDICT_OK)
        self.assertIsNone(scan.unreadable_reason)
        self.assertIn("apto", scan.analysis_text.lower())

    def test_api_failure_fallback_unknown_has_reason_null_and_text(self):
        failing = MagicMock()
        failing.messages.create.side_effect = Exception("API down")
        with patch("apps.scanner.services.anthropic.Anthropic", return_value=failing):
            response = _post_image(self.client)
        scan = ScanEntry.objects.latest("created_at")
        self.assertEqual(scan.verdict, ScanEntry.VERDICT_UNKNOWN)
        # Service failure is not an image problem → reason is null.
        self.assertIsNone(scan.unreadable_reason)
        self.assertTrue(scan.analysis_text.strip())
        self.assertNotEqual(scan.analysis_text.strip().lower(), "desconocido")
        self.assertIsNone(response.data["data"]["unreadable_reason"])
