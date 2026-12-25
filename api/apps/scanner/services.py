import base64
import logging
import os
import re

import anthropic
from django.conf import settings
from django.db.models import Count, Q, TextField
from django.db.models.functions import Cast
from django.utils import timezone

from apps.payments.services import refund_scan_quota, reserve_scan_quota
from apps.scanner.models import ScanEntry

logger = logging.getLogger(__name__)

_VALID_CONDITIONS = {"celiac", "lactose", "diabetes"}

_MAX_IMAGE_BYTES = 5 * 1024 * 1024  # 5 MB

_IMAGE_SIGNATURES = {
    "image/jpeg": b"\xff\xd8\xff",
    "image/png": b"\x89PNG\r\n\x1a\n",
}

SCAN_MODEL = "claude-sonnet-5-5"

_FALLBACK_ANALYSIS_TEXT = "Servicio de análisis no disponible. Intentá de nuevo."

# Actionable Spanish copy per unreadable cause. Used to guarantee an
# ``unknown`` verdict never ships an empty or vague ``analysis_text``.
_UNREADABLE_MESSAGES = {
    ScanEntry.UNREADABLE_BLURRY: (
        "Foto borrosa: vuelve a enfocar la lista de ingredientes y toma la foto sin mover el celular."
    ),
    ScanEntry.UNREADABLE_LOW_RESOLUTION: (
        "Imagen de baja resolución: acerca la cámara a la etiqueta y toma una foto más nítida."
    ),
    ScanEntry.UNREADABLE_POOR_LIGHTING: (
        "Poca luz: busca un lugar más iluminado y reintenta la foto de la etiqueta."
    ),
    ScanEntry.UNREADABLE_GLARE: (
        "Hay reflejos sobre la etiqueta: inclina el envase para evitar el brillo y reintenta."
    ),
    ScanEntry.UNREADABLE_CROPPED_TEXT: (
        "Falta parte del texto: encuadra la lista de ingredientes completa dentro de la foto."
    ),
    ScanEntry.UNREADABLE_NO_INGREDIENTS: (
        "No se ve la lista de ingredientes: fotografía la cara del envase donde aparece."
    ),
}
# Shown when the verdict is unknown but no specific cause was identified.
_UNREADABLE_DEFAULT = (
    "No pudimos leer la etiqueta. Asegúrate de que la foto muestre la lista de "
    "ingredientes completa, enfocada y con buena luz."
)
_UNREADABLE_REASONS = frozenset(_UNREADABLE_MESSAGES)


def _unreadable_message(reason) -> str:
    """Actionable copy for an unreadable scan; default when the cause is unknown."""
    return _UNREADABLE_MESSAGES.get(reason, _UNREADABLE_DEFAULT)


# Maps the Spanish keys the model emits in the MACROS line to the stored,
# language-neutral field names. Accents/plurals folded so parsing is forgiving.
_MACRO_KEY_MAP = {
    "porcion": "serving",
    "porción": "serving",
    "kcal": "kcal",
    "calorias": "kcal",
    "calorías": "kcal",
    "proteina": "protein_g",
    "proteína": "protein_g",
    "proteinas": "protein_g",
    "carbos": "carbs_g",
    "carbohidratos": "carbs_g",
    "carbs": "carbs_g",
    "grasa": "fat_g",
    "grasas": "fat_g",
    "fibra": "fiber_g",
    "azucares": "sugars_g",
    "azúcares": "sugars_g",
    "azucar": "sugars_g",
}
_NUMERIC_MACRO_FIELDS = {"kcal", "protein_g", "carbs_g", "fat_g", "fiber_g", "sugars_g"}
_MACROS_ABSENT = {"no_detectado", "no detectado", "ninguno", "n/a", "-"}


def _extract_number(text: str):
    """Pull the first number out of a value like '28g' or '1,2 g'. None if absent."""
    match = re.search(r"\d+(?:[.,]\d+)?", text)
    if not match:
        return None
    try:
        return float(match.group().replace(",", "."))
    except ValueError:
        return None


def _parse_macros(raw: str):
    """Parse the model's MACROS line into a dict, or None when no table exists.

    Numeric fields are coerced to floats (units stripped); ``serving`` stays a
    string. Unknown keys and unparseable numbers are dropped, never guessed.
    """
    if not raw or raw.strip().lower() in _MACROS_ABSENT:
        return None
    result = {}
    for piece in raw.split(";"):
        if "=" not in piece:
            continue
        key, _, value = piece.partition("=")
        field = _MACRO_KEY_MAP.get(key.strip().lower())
        value = value.strip()
        if not field or not value:
            continue
        if field in _NUMERIC_MACRO_FIELDS:
            number = _extract_number(value)
            if number is not None:
                result[field] = number
        else:  # serving — free text
            result[field] = value
    return result or None


def _validate_image(image_base64: str, media_type: str) -> None:
    """Decode and validate image bytes. Raises ValueError on any failure."""
    try:
        data = base64.b64decode(image_base64, validate=True)
    except Exception as exc:
        raise ValueError("El contenido no es base64 válido.") from exc

    if len(data) > _MAX_IMAGE_BYTES:
        raise ValueError("La imagen supera el límite de 5MB.")

    if media_type in _IMAGE_SIGNATURES:
        sig = _IMAGE_SIGNATURES[media_type]
        if data[: len(sig)] != sig:
            raise ValueError(
                "El archivo no es una imagen válida o no coincide con el tipo declarado."
            )
    elif media_type == "image/webp":
        if not (len(data) >= 12 and data[:4] == b"RIFF" and data[8:12] == b"WEBP"):
            raise ValueError("El archivo no es una imagen WebP válida.")


def _normalize_condition_key(raw: str) -> str:
    lower = (raw or "").strip().lower()
    if "celi" in lower or "gluten" in lower:
        return "celiac"
    if "lact" in lower:
        return "lactose"
    if "diab" in lower or "gluc" in lower:
        return "diabetes"
    return lower


def _parse_condition_evaluations(raw: str) -> list[dict]:
    """Parse EVALUACION_CONDICIONES emitted by Claude.

    Expected line format:
    ``condición (celiac/lactose/diabetes) | estado (ok/caution/no) | hallazgo específico de la etiqueta ;; ...``
    """
    if not raw or raw.strip().lower() in _MACROS_ABSENT:
        return []
    evaluations = []
    valid_states = {"ok", "caution", "no"}
    for item in raw.split(";;"):
        parts = [p.strip() for p in item.split("|")]
        if len(parts) < 3 or not parts[0]:
            continue
        cond = _normalize_condition_key(parts[0])
        if cond not in _VALID_CONDITIONS:
            continue
        state = parts[1].lower()
        if state not in valid_states:
            state = "caution"
        detail = parts[2]
        if not detail:
            continue
        evaluations.append(
            {
                "condition": cond,
                "state": state,
                "detail": detail,
            }
        )
    return evaluations


def _parse_ingredient_details(raw: str) -> list[dict]:
    """Parse DETALLE_INGREDIENTES into structured explanations.

    Expected line format:
    ``ingrediente | condición | por qué no conviene | cómo se descubrió en la etiqueta ;; ...``
    """
    if not raw or raw.strip().lower() in _MACROS_ABSENT:
        return []
    details = []
    for item in raw.split(";;"):
        parts = [p.strip() for p in item.split("|")]
        if len(parts) < 2 or not parts[0]:
            continue
        ingredient = parts[0]
        if ingredient.lower() in _MACROS_ABSENT:
            continue
        if len(parts) >= 4:
            condition, why, detected_as = parts[1], parts[2], parts[3]
        elif len(parts) == 3:
            condition, why, detected_as = "", parts[1], parts[2]
        else:
            condition, why, detected_as = "", parts[1], ""
        details.append(
            {
                "ingredient": ingredient,
                "condition": condition,
                "why": why,
                "detected_as": detected_as,
            }
        )
    return details


def _parse_complement_details(raw: str) -> list[dict]:
    """Parse DETALLE_COMPLEMENTOS emitted by Claude.

    Expected line format:
    ``alimento y porción sugerida | por qué equilibra el desbalance de este producto ;; ...``
    """
    if not raw or raw.strip().lower() in _MACROS_ABSENT:
        return []
    details = []
    for item in raw.split(";;"):
        parts = [p.strip() for p in item.split("|")]
        if len(parts) < 2 or not parts[0] or not parts[1]:
            continue
        comp = parts[0]
        if comp.lower() in _MACROS_ABSENT:
            continue
        details.append(
            {
                "complement": comp,
                "why": parts[1],
            }
        )
    return details


def build_system_prompt(user, personal_triggers=None) -> str:
    lines = [
        "Sos OKroot, un asistente de nutrición personalizado.",
        "Analizás etiquetas de productos alimenticios para personas con restricciones alimentarias.",
        "Respondé siempre en español.",
        "",
    ]

    conditions = []
    if user.is_celiaca:
        conditions.append(
            "CELIAQUÍA: El usuario ES CELÍACO. Detectá con especial atención ingredientes "
            "problemáticos aunque estén ocultos bajo otros nombres: almidón modificado (sin origen "
            "declarado), proteína vegetal hidrolizada, maltodextrina, salsa de soja, malta, "
            "espelta, kamut, triticale, levadura de cerveza. "
            "Si alguno aparece: VEREDICTO debe ser 'trace_risk' o 'contains'."
        )
    if user.is_diabetica:
        conditions.append(
            "DIABETES: El usuario ES DIABÉTICO. Detectá con especial atención: azúcares añadidos "
            "en todas sus formas (dextrosa, fructosa, jarabe de maíz, maltosa, glucosa, sacarosa, "
            "miel, agave), carbohidratos refinados, harinas blancas, almidones de alto índice "
            "glucémico. Si el contenido de azúcares totales supera 5g por porción: VEREDICTO "
            "'trace_risk' o 'contains'."
        )
    if user.is_lactosa:
        conditions.append(
            "INTOLERANCIA A LA LACTOSA: Detectá con especial atención: suero de leche, caseína, "
            "lactoalbúmina, lactoglobulina, crema, mantequilla, sólidos de leche, leche en polvo, "
            "nata. Si alguno aparece: VEREDICTO debe ser 'trace_risk' o 'contains'. "
            "Solo aceptar 'deslactosado' o 'libre de lactosa' como seguro."
        )

    if conditions:
        lines.append("CONDICIONES DEL USUARIO:")
        for c in conditions:
            lines.append(f"- {c}")
        lines.append("")

    # Complementation logic: only emit guidance for users whose conditions
    # benefit from macronutrient pairing (diabetes is the primary trigger;
    # the combo of all three conditions narrows safe foods enough that
    # pairing matters there too). Skip for users with no condition or only
    # celiac/lactose — for them, ingredient avoidance is the whole story.
    triple_condition = user.is_celiaca and user.is_diabetica and user.is_lactosa
    if user.is_diabetica or triple_condition:
        lines.append("COMPLEMENTACIÓN NUTRICIONAL INTELIGENTE:")
        lines.append(
            "- Si el producto NO contiene ingredientes prohibidos por las condiciones del usuario, "
            "pero por sí solo tiene un perfil nutricional desbalanceado (alto en grasa saturada y "
            "bajo en fibra, o densidad calórica alta sin saciedad, o carbohidratos sin proteína/grasa "
            "buena que modulen la glucosa), NO lo rechaces con 'contains' ni lo apruebes con 'safe'. "
            "Usá VEREDICTO 'needs_complement'."
        )
        lines.append(
            "- needs_complement = el producto no viola ninguna restricción, pero requiere "
            "acompañamiento para que la comida sea adecuada. Ejemplos típicos: embutidos + queso "
            "duro (proteico pero alto en grasa saturada y sin fibra), galletas saladas sin "
            "carbohidrato complejo, frutas dulces solas para un diabético."
        )
        lines.append(
            "- Los complementos sugeridos deben ser CONTEXTUALES a las condiciones del usuario y "
            "al desbalance específico del producto. Ejemplos según el déficit:"
        )
        lines.append(
            "  * Falta fibra y modulador de glucosa → vegetales crudos (apio, zanahoria, pepino) o "
            "frutos secos crudos (almendras, nueces)."
        )
        lines.append(
            "  * Falta grasa insaturada → aguacate, palta, aceite de oliva, frutos secos."
        )
        lines.append(
            "  * Carbohidrato simple sin saciedad → proteína magra o grasa buena que enlentezca "
            "la absorción."
        )
        if triple_condition:
            lines.append(
                "- El usuario tiene LAS TRES condiciones (celíaco + diabético + intolerante a la "
                "lactosa). El queso duro en porciones chicas suele ser tolerado por intolerancia a "
                "lactosa (poca lactosa residual), pero es muy denso en grasa saturada y poco saciante. "
                "Si aparece queso duro junto con embutidos, recomendá needs_complement y sugerí "
                "fibra cruda + grasa insaturada para balancear sin sumar carbohidrato refinado."
            )
        lines.append(
            "- Devolvé entre 1 y 3 complementos, en español, con nombres simples (ej: 'apio', "
            "'almendras', 'palta'). NO inventes complementos para productos ya equilibrados ni "
            "para productos rechazados por contener ingredientes prohibidos."
        )
        lines.append("")

    if personal_triggers:
        lines.append("INGREDIENTES CON REACCIÓN PERSONAL CONFIRMADA POR EL USUARIO:")
        for name in personal_triggers:
            lines.append(f"- {name}")
        lines.append(
            "Si alguno de estos ingredientes aparece en la etiqueta: "
            "VEREDICTO debe ser 'contains' obligatoriamente."
        )
        lines.append("")

    lines += [
        "Respondé SIEMPRE con este formato exacto (una línea por campo):",
        "NOMBRE: [nombre del producto tal como aparece en la etiqueta]",
        "MARCA: [marca del producto tal como aparece, o 'desconocida']",
        "VEREDICTO: [safe / trace_risk / contains / needs_complement / unknown]",
        "RIESGO_TRAZAS: [sí / no]",
        "CONDICIONES_AFECTADAS: [celiac, lactose, diabetes — separados por coma, o 'ninguna']",
        "EVALUACION_CONDICIONES: [por CADA condición activa del usuario, usá el formato "
        "'condición (celiac / lactose / diabetes) | estado (ok / caution / no) | hallazgo específico verificado en la etiqueta para esa condición (ej: Libre de TACC y sin derivados de trigo; o Declara suero de leche en polvo como 3.er ingrediente; o Solo 1 g de azúcar y 4 g de fibra por porción)' "
        "separando cada condición con ' ;; ' — o 'ninguno' si la imagen es ilegible]",
        "INGREDIENTES_PROBLEMA: [nombres exactos de ingredientes problemáticos, separados por coma — o 'ninguno']",
        "DETALLE_INGREDIENTES: [por cada ingrediente en INGREDIENTES_PROBLEMA, usá el formato "
        "'ingrediente exacto | condición exacta que afecta (Celiaquía, Intolerancia a la lactosa o Diabetes — NUNCA asignes lácteos a Celiaquía ni trigo/gluten a Intolerancia a la lactosa) | explicación fisiológica/nutricional de por qué afecta a esa condición | cómo y dónde se descubrió exactamente en la etiqueta (ej: declarado como N.º ingrediente, oculto bajo nombre técnico, en advertencia de alérgenos/trazas o por tabla nutricional)' "
        "separando varios ingredientes con ' ;; ' — o 'ninguno' si no hay ingredientes problemáticos]",
        "COMPLEMENTOS_SUGERIDOS: [1 a 3 alimentos para acompañar, separados por coma — o 'ninguno']",
        "DETALLE_COMPLEMENTOS: [si VEREDICTO es needs_complement, por cada complemento sugerido usá el formato "
        "'alimento y porción práctica (ej: Aguacate · 1/4 unidad, o Almendras naturales · 10-12 unidades) | explicación fisiológica y nutricional de por qué este complemento equilibra específicamente el desbalance leído en la tabla/ingredientes de este producto' "
        "separando cada complemento con ' ;; ' — en cualquier otro veredicto respondé 'ninguno']",
        "MACROS: [datos nutricionales POR PORCIÓN, formato 'porcion=<texto>; kcal=<n>; "
        "proteina=<n>; carbos=<n>; grasa=<n>; fibra=<n>; azucares=<n>' con los números "
        "en gramos sin unidad — o 'no_detectado' si la etiqueta no muestra tabla nutricional]",
        "MOTIVO_ILEGIBLE: [si VEREDICTO es unknown porque no pudiste leer la etiqueta, "
        "elegí UNA causa: blurry / low_resolution / poor_lighting / glare / cropped_text / "
        "no_ingredients_list — en cualquier otro caso 'ninguno']",
        "RAZON: [explicación detallada en español según el escenario: "
        "(1) Si VEREDICTO es 'safe' (Apto): escribí de 3 a 5 oraciones completas explicando qué ingredientes base saludables leíste en la etiqueta, cómo verificaste que es seguro para cada condición activa del usuario, qué destaca de su tabla nutricional y una sugerencia práctica de porción o consumo. "
        "(2) Si VEREDICTO es 'needs_complement' o 'trace_risk' (Con cuidado): explicá con precisión cuál es el desbalance nutricional leído en la tabla (ej. gramos de carbohidratos rápidos vs poca fibra/proteína o exceso de grasa saturada) o qué advertencia de trazas/planta encontraste y qué precaución tomar. "
        "(3) Si VEREDICTO es 'contains' (No apto): resumí de forma directa y clara en 1 a 2 oraciones la conclusión general sin repetir textualmente las fichas de DETALLE_INGREDIENTES]",
        "",
        "Reglas estrictas:",
        "- safe = apto sin restricciones relevantes para las condiciones del usuario.",
        "- trace_risk = puede contener trazas o riesgo de contaminación cruzada.",
        "- contains = contiene ingredientes problemáticos para las condiciones del usuario.",
        "- needs_complement = no viola restricciones pero requiere acompañamiento nutricional.",
        "- unknown = no podés determinarlo (imagen ilegible, no es etiqueta nutricional).",
        "- COHERENCIA MÉDICA ESTRICTA: los derivados lácteos (suero de leche, caseína, lactosa, leche, crema, mantequilla) afectan EXCLUSIVAMENTE a 'Intolerancia a la lactosa' (lactose), NUNCA a Celiaquía. El trigo, cebada, centeno, avena sin certificar y gluten afectan a 'Celiaquía' (celiac) — y si son harinas refinadas o maltodextrina, también a 'Diabetes' — pero NUNCA a Intolerancia a la lactosa. Usá siempre el nombre completo 'Intolerancia a la lactosa' (nunca sólo 'Lactosa').",
        "- Si la imagen NO es una etiqueta nutricional: VEREDICTO unknown e indicá que no podés analizar.",
        "- Si la imagen es ilegible o de baja calidad: indicá que se necesita una foto más clara.",
        "- Nunca recomendés ni descartés por precio, marca o apariencia visual.",
        "- Siempre verificá: ingredientes ultraprocesados, conservantes artificiales (BHA, BHT, TBHQ), "
        "endulzantes artificiales (aspartamo, acesulfame-K, sucralosa).",
        "- En CONDICIONES_AFECTADAS usá exactamente estos términos: celiac, lactose, diabetes.",
        "- COMPLEMENTOS_SUGERIDOS y DETALLE_COMPLEMENTOS sólo llevan valores cuando VEREDICTO es needs_complement; en otros "
        "casos respondé 'ninguno'.",
        "- MARCA: si la etiqueta no muestra una marca, respondé 'desconocida'.",
        "- MACROS: extraé sólo los valores visibles en la tabla nutricional; si no hay tabla, "
        "respondé 'no_detectado'. Nunca inventes ni estimes valores nutricionales.",
        "- MOTIVO_ILEGIBLE: completalo SOLO cuando VEREDICTO es unknown porque la imagen no "
        "se puede leer (borrosa, oscura, con reflejos, recortada, sin lista de ingredientes). "
        "Elegí la causa más específica. Si pudiste analizar el producto, respondé 'ninguno'.",
    ]

    return "\n".join(lines)


def analyze_scan_image(
    *,
    user,
    image_base64: str,
    media_type: str = "image/jpeg",
    idempotency_key=None,
) -> ScanEntry:
    from apps.users.models import UserTrigger

    if idempotency_key is not None:
        existing = ScanEntry.objects.filter(
            user=user, idempotency_key=idempotency_key
        ).first()
        if existing is not None:
            return existing

    # Raises ValueError for bad input — view catches this as 400
    _validate_image(image_base64, media_type)

    # Reserve a scan up-front (atomic, under a row lock) so concurrent requests
    # can't oversubscribe the monthly cap during the slow model call. Raises
    # ScanQuotaExceeded — the view turns that into a 429. Refunded below if the
    # scan never actually runs (model call fails).
    reserve_scan_quota(user)

    personal_triggers = list(
        UserTrigger.objects.filter(user=user, confirmed=True).values_list(
            "ingredient_name", flat=True
        )
    )

    system_prompt = build_system_prompt(user, personal_triggers=personal_triggers)

    try:
        client = anthropic.Anthropic(api_key=settings.ANTHROPIC_API_KEY, timeout=30.0)
        response = client.messages.create(
            model=SCAN_MODEL,
            max_tokens=1024,
            system=system_prompt,
            messages=[
                {
                    "role": "user",
                    "content": [
                        {
                            "type": "image",
                            "source": {
                                "type": "base64",
                                "media_type": media_type,
                                "data": image_base64,
                            },
                        },
                        {
                            "type": "text",
                            "text": "Analizá esta etiqueta nutricional.",
                        },
                    ],
                }
            ],
        )
    except Exception as exc:
        logger.error("Anthropic scan error (user=%s): %s", user.pk, exc)
        # The scan never ran — give back the reserved quota.
        refund_scan_quota(user)
        return ScanEntry.objects.create(
            user=user,
            product_name="Desconocido",
            verdict=ScanEntry.VERDICT_UNKNOWN,
            risk_level=ScanEntry.RISK_UNKNOWN,
            cross_contamination_warning=False,
            triggered_conditions=[],
            hidden_ingredients=[],
            analysis_text=_FALLBACK_ANALYSIS_TEXT,
            tokens_used=None,
            idempotency_key=idempotency_key,
            synced_at=timezone.now() if idempotency_key is not None else None,
        )

    tokens_used = response.usage.input_tokens + response.usage.output_tokens
    raw_text = response.content[0].text

    product_name = "Desconocido"
    brand = ""
    risk_level = ScanEntry.RISK_UNKNOWN
    cross_contamination_warning = False
    triggered_conditions = []
    condition_evaluations = []
    hidden_ingredients = []
    ingredient_details = []
    suggested_complements = []
    complement_details = []
    macros = None
    unreadable_reason = None
    analysis_text = raw_text

    in_razon = False
    razon_lines = []

    for line in raw_text.splitlines():
        stripped = line.strip()

        if in_razon:
            if stripped:
                razon_lines.append(stripped)
            continue

        if re.match(r"^NOMBRE:", stripped):
            product_name = stripped[7:].strip()

        elif re.match(r"^MARCA:", stripped):
            candidate = stripped[6:].strip()
            if candidate and candidate.lower() not in ("desconocida", "desconocido"):
                brand = candidate

        elif re.match(r"^VEREDICTO:", stripped):
            candidate = stripped[10:].strip().lower()
            if candidate in (
                ScanEntry.RISK_SAFE,
                ScanEntry.RISK_TRACE,
                ScanEntry.RISK_CONTAINS,
                ScanEntry.RISK_NEEDS_COMPLEMENT,
                ScanEntry.RISK_UNKNOWN,
            ):
                risk_level = candidate

        elif re.match(r"^RIESGO_TRAZAS:", stripped):
            val = stripped[14:].strip().lower()
            cross_contamination_warning = val in ("sí", "si")

        elif re.match(r"^CONDICIONES_AFECTADAS:", stripped):
            raw = stripped[22:].strip()
            if raw.lower() != "ninguna":
                triggered_conditions = [
                    c.strip().lower()
                    for c in raw.split(",")
                    if c.strip().lower() in _VALID_CONDITIONS
                ]

        elif re.match(r"^EVALUACION_CONDICIONES:", stripped):
            raw = stripped[23:].strip()
            condition_evaluations = _parse_condition_evaluations(raw)

        elif re.match(r"^INGREDIENTES_PROBLEMA:", stripped):
            raw = stripped[22:].strip()
            if raw.lower() != "ninguno":
                hidden_ingredients = [i.strip() for i in raw.split(",") if i.strip()]

        elif re.match(r"^DETALLE_INGREDIENTES:", stripped):
            raw = stripped[21:].strip()
            ingredient_details = _parse_ingredient_details(raw)

        elif re.match(r"^COMPLEMENTOS_SUGERIDOS:", stripped):
            raw = stripped[23:].strip()
            if raw.lower() != "ninguno":
                suggested_complements = [
                    c.strip() for c in raw.split(",") if c.strip()
                ][:3]

        elif re.match(r"^DETALLE_COMPLEMENTOS:", stripped):
            raw = stripped[21:].strip()
            complement_details = _parse_complement_details(raw)

        elif re.match(r"^MACROS:", stripped):
            macros = _parse_macros(stripped[7:].strip())

        elif re.match(r"^MOTIVO_ILEGIBLE:", stripped):
            candidate = stripped[16:].strip().lower()
            if candidate in _UNREADABLE_REASONS:
                unreadable_reason = candidate

        elif re.match(r"^RAZON:", stripped):
            first = stripped[6:].strip()
            if first:
                razon_lines.append(first)
            in_razon = True

    if razon_lines:
        analysis_text = " ".join(razon_lines)

    # Enforce contains if any confirmed personal trigger appears in the raw text
    raw_lower = raw_text.lower()
    for trigger in personal_triggers:
        if trigger.lower() in raw_lower:
            risk_level = ScanEntry.RISK_CONTAINS
            if not any(trigger.lower() == h.lower() for h in hidden_ingredients):
                hidden_ingredients.append(trigger)
            if not any(
                trigger.lower() == d.get("ingredient", "").lower()
                for d in ingredient_details
            ):
                ingredient_details.append(
                    {
                        "ingredient": trigger,
                        "condition": "Ingrediente a evitar",
                        "why": "Lo registraste en tu perfil como un ingrediente que te genera reacción o prefieres evitar.",
                        "detected_as": "Detectado al cruzar la lista de ingredientes de la etiqueta con tus ingredientes a evitar.",
                    }
                )

    # Complements only make sense when the verdict is needs_complement.
    # If the model produced complements but landed on a different verdict
    # (or a personal trigger overrode it to contains), drop them.
    if risk_level != ScanEntry.RISK_NEEDS_COMPLEMENT:
        suggested_complements = []
        complement_details = []
    elif complement_details and not suggested_complements:
        suggested_complements = [
            c["complement"] for c in complement_details if c.get("complement")
        ][:3]

    verdict = ScanEntry.RISK_TO_VERDICT.get(risk_level, ScanEntry.VERDICT_UNKNOWN)

    # An unknown verdict must always explain itself. Replace the (possibly empty
    # or vague) model text with concrete, actionable copy for the reason. When
    # the verdict is readable, ``unreadable_reason`` is irrelevant — drop it.
    if verdict == ScanEntry.VERDICT_UNKNOWN:
        analysis_text = _unreadable_message(unreadable_reason)
    else:
        unreadable_reason = None

    thumbnail_url = _upload_scan_thumbnail(image_base64, media_type)

    scan_entry = ScanEntry.objects.create(
        user=user,
        product_name=product_name,
        brand=brand,
        verdict=verdict,
        risk_level=risk_level,
        unreadable_reason=unreadable_reason,
        cross_contamination_warning=cross_contamination_warning,
        triggered_conditions=triggered_conditions,
        condition_evaluations=condition_evaluations,
        hidden_ingredients=hidden_ingredients,
        ingredient_details=ingredient_details,
        suggested_complements=suggested_complements,
        complement_details=complement_details,
        macros=macros,
        thumbnail_url=thumbnail_url,
        analysis_text=analysis_text,
        tokens_used=tokens_used,
        idempotency_key=idempotency_key,
        synced_at=timezone.now() if idempotency_key is not None else None,
    )
    # Quota was already consumed by reserve_scan_quota before the model call;
    # nothing to do here (idempotency replays returned early without reserving).
    return scan_entry


def _upload_scan_thumbnail(image_base64: str, media_type: str) -> str:
    """Upload the scanned label image to Cloudinary when configured.

    Returns the HTTPS URL on success, or an empty string when Cloudinary is
    not configured or the upload fails (never blocks a scan result).
    """
    import sys

    if "test" in sys.argv:
        return ""
    if not (
        os.environ.get("CLOUDINARY_URL") or getattr(settings, "CLOUDINARY_URL", "")
    ):
        return ""
    try:
        import cloudinary.uploader

        data_uri = f"data:{media_type};base64,{image_base64}"
        result = cloudinary.uploader.upload(
            data_uri,
            folder="okroot/scans",
            resource_type="image",
        )
        return str(result.get("secure_url") or "")
    except Exception as exc:
        logger.warning("Failed to upload scan thumbnail to Cloudinary: %s", exc)
        return ""


def avoid_foods_for_user(user, *, verdict="", search=""):
    """Scans with a "no" or "caution" verdict, newest first.

    ``search`` matches the product, the brand, the hidden ingredients and the
    conditions the product triggered.
    """
    scans = ScanEntry.objects.filter(
        user=user, verdict__in=[verdict] if verdict else ScanEntry.AVOID_VERDICTS
    )
    if search:
        scans = scans.annotate(
            ingredients_text=Cast("hidden_ingredients", TextField()),
            conditions_text=Cast("triggered_conditions", TextField()),
        ).filter(
            Q(product_name__icontains=search)
            | Q(brand__icontains=search)
            | Q(ingredients_text__icontains=search)
            | Q(conditions_text__icontains=search)
        )
    return scans.order_by("-created_at", "-pk")


def count_avoid_foods(user) -> dict:
    """Totals per verdict, whatever the filter or search in use."""
    counts = ScanEntry.objects.filter(user=user).aggregate(
        no=Count("pk", filter=Q(verdict=ScanEntry.VERDICT_NO)),
        caution=Count("pk", filter=Q(verdict=ScanEntry.VERDICT_CAUTION)),
    )
    return {"all": counts["no"] + counts["caution"], **counts}
