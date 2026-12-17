"""Unit tests for symbols exported by ``apps.scanner.services``.

Integration coverage of the ``analyze_scan_image`` pipeline lives in
``test_views.py`` (validation, rate limiting, fallback) and
``test_scanner_layered.py`` (trigger overrides, end-to-end persistence).
This file only covers ``build_system_prompt`` directly.
"""

import anthropic
from django.test import TestCase

from apps.scanner.services import (
    _parse_complement_details,
    _parse_condition_evaluations,
    _parse_ingredient_details,
    _parse_macros,
    build_system_prompt,
)
from apps.users.models import User


class BuildSystemPromptTest(TestCase):
    def setUp(self):
        self.user = User.objects.create_user(
            email="prompt@example.com",
            name="Prompt User",
            password="testpass123",
        )

    def test_no_triggers_excludes_personal_triggers_section(self):
        prompt = build_system_prompt(self.user)
        self.assertNotIn("REACCIÓN PERSONAL CONFIRMADA", prompt)

    def test_passed_triggers_appear_in_prompt(self):
        prompt = build_system_prompt(
            self.user, personal_triggers=["leche", "maltodextrina"]
        )
        self.assertIn("REACCIÓN PERSONAL CONFIRMADA", prompt)
        self.assertIn("leche", prompt)
        self.assertIn("maltodextrina", prompt)

    def test_no_conditions_excludes_conditions_section(self):
        prompt = build_system_prompt(self.user)
        self.assertNotIn("CONDICIONES DEL USUARIO", prompt)

    def test_celiac_user_gets_celiac_section(self):
        self.user.is_celiaca = True
        self.user.save()
        prompt = build_system_prompt(self.user)
        self.assertIn("CELIAQUÍA", prompt)
        self.assertIn("maltodextrina", prompt)  # listed in the celiac block

    def test_diabetic_user_gets_diabetes_section(self):
        self.user.is_diabetica = True
        self.user.save()
        prompt = build_system_prompt(self.user)
        self.assertIn("DIABETES", prompt)

    def test_lactose_user_gets_lactose_section(self):
        self.user.is_lactosa = True
        self.user.save()
        prompt = build_system_prompt(self.user)
        self.assertIn("INTOLERANCIA A LA LACTOSA", prompt)

    def test_prompt_specifies_required_output_format(self):
        prompt = build_system_prompt(self.user)
        # The parser in `analyze_scan_image` relies on these field labels.
        for field in (
            "NOMBRE:",
            "MARCA:",
            "VEREDICTO:",
            "RIESGO_TRAZAS:",
            "CONDICIONES_AFECTADAS:",
            "EVALUACION_CONDICIONES:",
            "INGREDIENTES_PROBLEMA:",
            "DETALLE_INGREDIENTES:",
            "COMPLEMENTOS_SUGERIDOS:",
            "DETALLE_COMPLEMENTOS:",
            "MACROS:",
            "MOTIVO_ILEGIBLE:",
            "RAZON:",
        ):
            self.assertIn(field, prompt)


class ParseConditionAndComplementDetailsTest(TestCase):
    def test_parses_condition_evaluations(self):
        raw = (
            "celiac | ok | Libre de gluten y sin derivados de trigo ;; "
            "lactose | no | Declara suero de leche en polvo como 3.er ingrediente"
        )
        parsed = _parse_condition_evaluations(raw)
        self.assertEqual(len(parsed), 2)
        self.assertEqual(parsed[0]["condition"], "celiac")
        self.assertEqual(parsed[0]["state"], "ok")
        self.assertIn("Libre de gluten", parsed[0]["detail"])
        self.assertEqual(parsed[1]["condition"], "lactose")
        self.assertEqual(parsed[1]["state"], "no")
        self.assertIn("suero de leche", parsed[1]["detail"])

    def test_parses_complement_details(self):
        raw = (
            "Aguacate · 1/4 unidad | Aporta grasa monoinsaturada que aplana la curva de glucosa ;; "
            "Almendras naturales · 10 unidades | Suma fibra y proteína vegetal"
        )
        parsed = _parse_complement_details(raw)
        self.assertEqual(len(parsed), 2)
        self.assertEqual(parsed[0]["complement"], "Aguacate · 1/4 unidad")
        self.assertIn("grasa monoinsaturada", parsed[0]["why"])


class ParseIngredientDetailsTest(TestCase):
    def test_parses_multiple_ingredients_with_why_and_detected_as(self):
        raw = (
            "maltodextrina | celiac | Puede derivar de trigo sin declarar | "
            "Declarado como espesante en la lista de ingredientes ;; "
            "suero de leche | lactose | Aporta lactosa concentrada | "
            "Detectado como derivado lácteo en ingredientes"
        )
        parsed = _parse_ingredient_details(raw)
        self.assertEqual(len(parsed), 2)
        self.assertEqual(parsed[0]["ingredient"], "maltodextrina")
        self.assertEqual(parsed[0]["condition"], "celiac")
        self.assertIn("trigo", parsed[0]["why"])
        self.assertIn("espesante", parsed[0]["detected_as"])
        self.assertEqual(parsed[1]["ingredient"], "suero de leche")

    def test_returns_empty_list_on_ninguno(self):
        self.assertEqual(_parse_ingredient_details("ninguno"), [])
        self.assertEqual(_parse_ingredient_details(""), [])


class ParseMacrosTest(TestCase):
    def test_full_line_parses_numbers_and_serving(self):
        result = _parse_macros(
            "porcion=30g; kcal=130; proteina=2,5; carbos=28; grasa=1; fibra=1.2; azucares=0.5"
        )
        self.assertEqual(
            result,
            {
                "serving": "30g",
                "kcal": 130.0,
                "protein_g": 2.5,
                "carbs_g": 28.0,
                "fat_g": 1.0,
                "fiber_g": 1.2,
                "sugars_g": 0.5,
            },
        )

    def test_absent_table_returns_none(self):
        self.assertIsNone(_parse_macros("no_detectado"))
        self.assertIsNone(_parse_macros(""))

    def test_units_stripped_and_unknown_keys_dropped(self):
        result = _parse_macros("kcal=210 kcal; sodio=0.4; proteina=8 g")
        self.assertEqual(result, {"kcal": 210.0, "protein_g": 8.0})

    def test_garbage_returns_none(self):
        self.assertIsNone(_parse_macros("totalmente ilegible"))


class AnthropicClientCompatibilityTest(TestCase):
    def test_client_builds_with_installed_httpx(self):
        """Guards the anthropic/httpx pairing: a mismatch breaks every scan."""
        client = anthropic.Anthropic(api_key="sk-ant-test", timeout=30.0)
        self.assertIsNotNone(client)
