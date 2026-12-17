import base64
from unittest.mock import MagicMock, patch

from django.test import TestCase
from rest_framework import status
from rest_framework.test import APITestCase

from apps.scanner.models import ScanEntry
from apps.scanner.services import analyze_scan_image, build_system_prompt
from apps.users.models import User

# Minimal valid JPEG magic + padding so _validate_image() lets the call through
_JPEG_MAGIC = bytes([0xFF, 0xD8, 0xFF, 0xE0]) + b"\x00" * 20
VALID_JPEG_B64 = base64.b64encode(_JPEG_MAGIC).decode()

ANALYZE_URL = "/api/scanner/analyze/"


def _mock_anthropic(raw_text, *, input_tokens=120, output_tokens=80):
    msg = MagicMock()
    msg.content = [MagicMock(text=raw_text)]
    msg.usage.input_tokens = input_tokens
    msg.usage.output_tokens = output_tokens
    client = MagicMock()
    client.messages.create.return_value = msg
    return client


class BuildSystemPromptComplementationTest(TestCase):
    """The prompt should only carry the complementation block when it's
    likely to fire — diabetic users, or the celiac+diabetic+lactose combo —
    so token use stays low for the common single-condition case."""

    def _make_user(self, **flags):
        return User.objects.create_user(
            email=f"u{abs(hash(frozenset(flags.items())))}@example.com",
            name="U",
            password="testpass123",
            **flags,
        )

    def test_no_condition_user_has_no_complement_block(self):
        prompt = build_system_prompt(self._make_user())
        self.assertNotIn("COMPLEMENTACIÓN", prompt)
        self.assertNotIn("needs_complement = el producto", prompt)

    def test_celiac_only_user_has_no_complement_block(self):
        prompt = build_system_prompt(self._make_user(is_celiaca=True))
        self.assertNotIn("COMPLEMENTACIÓN", prompt)

    def test_diabetic_user_gets_complement_block(self):
        prompt = build_system_prompt(self._make_user(is_diabetica=True))
        self.assertIn("COMPLEMENTACIÓN", prompt)
        self.assertIn("needs_complement", prompt)

    def test_triple_condition_user_gets_cheese_guidance(self):
        prompt = build_system_prompt(
            self._make_user(is_celiaca=True, is_diabetica=True, is_lactosa=True)
        )
        self.assertIn("LAS TRES condiciones", prompt)
        self.assertIn("queso duro", prompt)

    def test_complement_field_in_output_contract(self):
        prompt = build_system_prompt(self._make_user(is_diabetica=True))
        self.assertIn("COMPLEMENTOS_SUGERIDOS:", prompt)


class AnalyzeScanComplementParsingTest(TestCase):
    def setUp(self):
        self.user = User.objects.create_user(
            email="diab@example.com",
            name="Diab",
            password="testpass123",
            is_diabetica=True,
        )

    def test_jamon_pepperoni_queso_returns_needs_complement_with_suggestions(self):
        """The flagship case: a diabetic snacks on jamón serrano + pepperoni
        + queso. The product itself has no forbidden ingredient, but the
        macro profile (high saturated fat, no fiber) is unbalanced. The
        model should answer needs_complement and propose pairings."""
        raw = (
            "NOMBRE: Tabla de jamón serrano, pepperoni y queso\n"
            "VEREDICTO: needs_complement\n"
            "RIESGO_TRAZAS: no\n"
            "CONDICIONES_AFECTADAS: ninguna\n"
            "INGREDIENTES_PROBLEMA: ninguno\n"
            "COMPLEMENTOS_SUGERIDOS: apio, almendras\n"
            "RAZON: Proteico pero alto en grasa saturada y sin fibra. "
            "Acompañalo con vegetales crudos y frutos secos para modular la glucosa."
        )
        with patch(
            "apps.scanner.services.anthropic.Anthropic",
            return_value=_mock_anthropic(raw),
        ):
            entry = analyze_scan_image(
                user=self.user,
                image_base64=VALID_JPEG_B64,
                media_type="image/jpeg",
            )

        self.assertEqual(entry.risk_level, ScanEntry.RISK_NEEDS_COMPLEMENT)
        self.assertEqual(entry.verdict, ScanEntry.VERDICT_NEEDS_COMPLEMENT)
        self.assertEqual(entry.suggested_complements, ["apio", "almendras"])
        self.assertIn("modular la glucosa", entry.analysis_text)

    def test_complements_dropped_when_verdict_is_safe(self):
        """If the model accidentally fills complements on a safe product,
        the service drops them — complements only make sense for the
        needs_complement verdict."""
        raw = (
            "NOMBRE: Manzana\n"
            "VEREDICTO: safe\n"
            "RIESGO_TRAZAS: no\n"
            "CONDICIONES_AFECTADAS: ninguna\n"
            "INGREDIENTES_PROBLEMA: ninguno\n"
            "COMPLEMENTOS_SUGERIDOS: almendras\n"
            "RAZON: Apto."
        )
        with patch(
            "apps.scanner.services.anthropic.Anthropic",
            return_value=_mock_anthropic(raw),
        ):
            entry = analyze_scan_image(
                user=self.user,
                image_base64=VALID_JPEG_B64,
            )

        self.assertEqual(entry.risk_level, ScanEntry.RISK_SAFE)
        self.assertEqual(entry.suggested_complements, [])

    def test_complements_truncated_to_three(self):
        raw = (
            "NOMBRE: Snack\n"
            "VEREDICTO: needs_complement\n"
            "RIESGO_TRAZAS: no\n"
            "CONDICIONES_AFECTADAS: ninguna\n"
            "INGREDIENTES_PROBLEMA: ninguno\n"
            "COMPLEMENTOS_SUGERIDOS: apio, almendras, palta, pepino, zanahoria\n"
            "RAZON: ..."
        )
        with patch(
            "apps.scanner.services.anthropic.Anthropic",
            return_value=_mock_anthropic(raw),
        ):
            entry = analyze_scan_image(user=self.user, image_base64=VALID_JPEG_B64)

        self.assertEqual(len(entry.suggested_complements), 3)
        self.assertEqual(entry.suggested_complements, ["apio", "almendras", "palta"])


class AnalyzeEndpointComplementResponseTest(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user(
            email="api-diab@example.com",
            name="ApiDiab",
            password="testpass123",
            is_celiaca=True,
            is_diabetica=True,
            is_lactosa=True,
        )
        self.client.force_authenticate(user=self.user)

    def test_response_exposes_suggested_complements(self):
        raw = (
            "NOMBRE: Tabla de fiambres y queso\n"
            "VEREDICTO: needs_complement\n"
            "RIESGO_TRAZAS: no\n"
            "CONDICIONES_AFECTADAS: ninguna\n"
            "INGREDIENTES_PROBLEMA: ninguno\n"
            "COMPLEMENTOS_SUGERIDOS: apio, almendras\n"
            "RAZON: Proteico pero alto en grasa saturada y sin fibra."
        )
        with patch(
            "apps.scanner.services.anthropic.Anthropic",
            return_value=_mock_anthropic(raw),
        ):
            response = self.client.post(
                ANALYZE_URL,
                {"image_base64": VALID_JPEG_B64, "media_type": "image/jpeg"},
                format="json",
            )

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        data = response.data["data"]
        self.assertEqual(data["verdict"], ScanEntry.VERDICT_NEEDS_COMPLEMENT)
        self.assertEqual(data["risk_level"], ScanEntry.RISK_NEEDS_COMPLEMENT)
        self.assertEqual(data["suggested_complements"], ["apio", "almendras"])
