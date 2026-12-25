"""Idempotent first load of the OKroot product catalog.

The copy started as the landing's (`page/src/components/Features.astro`,
`FaqSection.astro`); after the first run Lúmina OS edits the records. The free
scan quota comes from `apps.payments.constants` and the Pro price from
`PRO_PRICE_USD`, the same values the app enforces and Stripe charges, so the
catalog cannot advertise anything else. Each plan lists only what the backend
gives it.

Without `--sync` only missing records are created: an existing plan keeps its
status, price and features. `--sync` rewrites every seeded feature, plan (with
its prices and feature links) and FAQ with these values; the product profile
and records with other codes are never touched. FAQs about price, early access
and where health data lives are left out because their landing answers
contradict the app or a pending decision.
"""

from decimal import Decimal
from typing import Any

from django.conf import settings
from django.core.management.base import BaseCommand
from django.db import transaction

from apps.catalog.models import (
    BillingInterval,
    CatalogChangeLog,
    CatalogFaq,
    CatalogFeature,
    CatalogPlan,
    CatalogPlanFeature,
    CatalogPlanPrice,
    FaqCategory,
    FaqSurface,
    FeatureStatus,
    LimitValueType,
    PlanStatus,
    PricingMode,
    ProductAvailability,
    ProductProfile,
)
from apps.payments.constants import FREE_MONTHLY_SCAN_LIMIT, STRIPE_CURRENCY


def _text(es: str, en: str) -> dict[str, str]:
    return {"es": es, "en": en}


def _profile_defaults() -> dict[str, Any]:
    return {
        "slug": settings.CATALOG_PRODUCT_SLUG,
        "availability": ProductAvailability.BETA,
        "waitlist_url": None,
        "docs_url": settings.CATALOG_DOCS_URL,
        "support_email": settings.SUPPORT_EMAIL,
        "contact_whatsapp": None,
        "supported_locales": ["es", "en"],
        "tagline": _text(
            "Fotografía la etiqueta. Sabe en segundos si puedes comerla.",
            "Photograph the label. Know in seconds whether you can eat it.",
        ),
        "summary": _text(
            "Para quien tiene celiaquía, diabetes tipo 2 o intolerancia a la lactosa: escanea "
            "etiquetas, lleva tu diario y encuentra recetas que sí puedes comer.",
            "For people with coeliac disease, type 2 diabetes or lactose intolerance: scan "
            "labels, keep your food diary and find recipes you can actually eat.",
        ),
        "value_proposition": {
            "headline": _text("Quiero comer sin adivinar", "Eat without guessing"),
            "subheadline": _text(
                "La IA identifica ingredientes ocultos bajo nombres técnicos, en segundos.",
                "The AI spots ingredients hidden behind technical names, in seconds.",
            ),
            "differentiators": [
                {
                    "code": "real_ai",
                    "title": _text(
                        "IA real, no una base de datos", "Real AI, not a database"
                    ),
                    "description": _text(
                        "Lee la etiqueta tal como está e identifica ingredientes técnicos y "
                        "trazas que suelen pasarse por alto.",
                        "Reads the label as printed and spots technical ingredients and "
                        "traces that are easy to miss.",
                    ),
                },
                {
                    "code": "three_conditions",
                    "title": _text(
                        "Tus tres condiciones a la vez", "Your three conditions at once"
                    ),
                    "description": _text(
                        "Un solo perfil para celiaquía, diabetes tipo 2 e intolerancia a la "
                        "lactosa.",
                        "One profile for coeliac disease, type 2 diabetes and lactose "
                        "intolerance.",
                    ),
                },
                {
                    "code": "works_offline",
                    "title": _text("Funciona sin internet", "Works offline"),
                    "description": _text(
                        "Registras lo que comiste aunque no tengas señal. Sincroniza solo.",
                        "Log what you ate even without signal. It syncs by itself.",
                    ),
                },
            ],
            "audiences": [
                {
                    "code": "coeliac",
                    "title": _text("Celiaquía", "Coeliac disease"),
                    "description": _text(
                        "Gluten y trazas en la etiqueta, sin adivinar.",
                        "Gluten and traces on the label, without guessing.",
                    ),
                },
                {
                    "code": "type_2_diabetes",
                    "title": _text("Diabetes tipo 2", "Type 2 diabetes"),
                    "description": _text(
                        "Azúcares y carbohidratos bajo sus nombres técnicos.",
                        "Sugars and carbohydrates under their technical names.",
                    ),
                },
                {
                    "code": "lactose_intolerance",
                    "title": _text("Intolerancia a la lactosa", "Lactose intolerance"),
                    "description": _text(
                        "Lácteos y derivados escondidos en la lista de ingredientes.",
                        "Dairy and derivatives hidden in the ingredient list.",
                    ),
                },
            ],
        },
        "announcement": None,
    }


def _feature(
    code: str,
    category: str,
    sort_order: int,
    name: tuple[str, str],
    summary: tuple[str, str],
    description: tuple[str, str],
    *,
    status: str = FeatureStatus.AVAILABLE,
    highlighted: bool = False,
) -> dict[str, Any]:
    return {
        "code": code,
        "category": category,
        "status": status,
        "is_highlighted": highlighted,
        "sort_order": sort_order,
        "name": _text(*name),
        "summary": _text(*summary),
        "description": _text(*description),
        "docs_path": None,
    }


INITIAL_FEATURES: list[dict[str, Any]] = [
    _feature(
        "label_scanner",
        "scanner",
        10,
        ("Scanner IA", "AI scanner"),
        (
            "Fotografías el producto y sabes en segundos si puedes comerlo.",
            "Photograph the product and know in seconds whether you can eat it.",
        ),
        (
            "La IA identifica ingredientes ocultos bajo nombres técnicos y trazas que suelen "
            "pasarse por alto, según tu perfil.",
            "The AI spots ingredients hidden behind technical names and traces that are easy "
            "to miss, according to your profile.",
        ),
        highlighted=True,
    ),
    _feature(
        "condition_profile",
        "profile",
        20,
        ("Perfil persistente", "Persistent profile"),
        (
            "Tu condición viaja contigo. No repites tu perfil en cada sesión.",
            "Your condition travels with you. No re-entering your profile every session.",
        ),
        (
            "Un perfil para tus tres condiciones a la vez, con alertas de ingredientes según "
            "lo que no puedes comer.",
            "One profile for your three conditions at once, with ingredient alerts based on "
            "what you cannot eat.",
        ),
    ),
    _feature(
        "curated_recipes",
        "recipes",
        30,
        ("Recetas curadas", "Curated recipes"),
        (
            "Solo ves recetas que puedes comer. Sin filtrar manualmente.",
            "You only see recipes you can eat. No manual filtering.",
        ),
        (
            "Recetas verificadas para tus restricciones, con favoritas y lista de compras.",
            "Recipes checked against your restrictions, with favourites and a shopping list.",
        ),
    ),
    _feature(
        "offline_diary",
        "diary",
        40,
        ("Diario offline", "Offline diary"),
        (
            "Registras lo que comiste aunque no tengas señal. Sincroniza solo.",
            "Log what you ate even without signal. It syncs by itself.",
        ),
        (
            "Tu diario y tu perfil funcionan sin conexión; cuando vuelve la señal, todo se "
            "sincroniza sin que hagas nada.",
            "Your diary and profile work offline; when the signal is back, everything syncs "
            "without you doing anything.",
        ),
    ),
    _feature(
        "weekly_market",
        "market",
        50,
        ("Mercado semanal", "Weekly market"),
        (
            "Tu lista de mercado de la semana, armada con alimentos que puedes comer.",
            "Your grocery list for the week, built from foods you can eat.",
        ),
        (
            "Cada semana recibes una lista base según tus condiciones. Agrega productos, "
            "ajusta cantidades y marca lo que ya compraste.",
            "Every week you get a base list that follows your conditions. Add products, "
            "adjust quantities and tick off what you already bought.",
        ),
    ),
    _feature(
        "foods_to_avoid",
        "scanner",
        60,
        ("Alimentos a evitar", "Foods to avoid"),
        (
            "Los productos que escaneaste y no te convienen, en un solo lugar.",
            "The products you scanned that do not suit you, in one place.",
        ),
        (
            "Filtra entre los que no puedes comer y los que piden precaución, y busca por "
            "producto, marca o ingrediente.",
            "Filter between those you cannot eat and those that call for caution, and "
            "search by product, brand or ingredient.",
        ),
    ),
]

FREE_FEATURES = [
    "label_scanner",
    "condition_profile",
    "curated_recipes",
    "offline_diary",
]
PRO_FEATURES = [*FREE_FEATURES, "weekly_market", "foods_to_avoid"]


def _pro_price() -> dict[str, Any]:
    return {
        "currency": STRIPE_CURRENCY.upper(),
        "interval": BillingInterval.MONTH,
        "amount": Decimal(str(settings.PRO_PRICE_USD)),
    }


def _scan_limit(value: int | None) -> list[dict[str, Any]]:
    return [
        {
            "key": "monthly_scans",
            "value": value,
            "value_type": LimitValueType.INTEGER,
            "label": _text(
                f"{value} escaneos de etiquetas al mes"
                if value
                else "Escaneo ilimitado",
                f"{value} label scans a month" if value else "Unlimited scans",
            ),
        }
    ]


def _initial_plans() -> list[dict[str, Any]]:
    return [
        {
            "code": "free",
            "status": PlanStatus.ACTIVE,
            "is_featured": False,
            "sort_order": 10,
            "name": _text("Gratis", "Free"),
            "description": _text(
                "Versión gratuita permanente. Sin tarjeta, sin caducidad.",
                "Free forever. No card, no expiry.",
            ),
            "badge": None,
            "pricing_mode": PricingMode.FREE,
            "prices": [],
            "limits": _scan_limit(FREE_MONTHLY_SCAN_LIMIT),
            "feature_codes": FREE_FEATURES,
            "cta_label": _text("Empezar gratis", "Start for free"),
        },
        {
            "code": "pro",
            "status": PlanStatus.ACTIVE,
            "is_featured": True,
            "sort_order": 20,
            "name": _text("Pro", "Pro"),
            "description": _text(
                "Todo lo de Gratis, sin límite de escaneos, con mercado semanal y alimentos "
                "a evitar.",
                "Everything in Free, with no scan limit, plus the weekly market and foods to "
                "avoid.",
            ),
            "badge": None,
            "pricing_mode": PricingMode.PAID,
            "prices": [_pro_price()],
            "limits": _scan_limit(None),
            "feature_codes": PRO_FEATURES,
            "cta_label": _text("Pasar a Pro", "Go Pro"),
        },
    ]


def _faq(
    code: str, category: str, sort_order: int, q: tuple[str, str], a: tuple[str, str]
):
    return {
        "code": code,
        "category": category,
        "surfaces": [FaqSurface.LANDING],
        "is_published": True,
        "sort_order": sort_order,
        "question": _text(*q),
        "answer": _text(*a),
    }


INITIAL_FAQS: list[dict[str, Any]] = [
    _faq(
        "install",
        FaqCategory.PRODUCT,
        10,
        ("¿Necesito descargarla?", "Do I need to download it?"),
        (
            "No. Se instala directo desde el navegador y queda como un ícono en tu pantalla de "
            "inicio, igual que cualquier app, sin pasar por la App Store ni Play Store.",
            "No. It installs straight from the browser and sits as an icon on your home "
            "screen like any app, without going through the App Store or Play Store.",
        ),
    ),
    _faq(
        "analysis_reliability",
        FaqCategory.PRODUCT,
        20,
        ("¿Qué tan confiable es el análisis?", "How reliable is the analysis?"),
        (
            "Lee la etiqueta tal como está e identifica ingredientes técnicos y trazas que "
            "suelen pasarse por alto. Aun así es una ayuda para decidir, no un reemplazo del "
            "criterio de tu médico ni de revisar la etiqueta cuando tengas una duda seria.",
            "It reads the label as printed and spots technical ingredients and traces that "
            "are easy to miss. It is still an aid to decide, not a replacement for your "
            "doctor's judgement or for checking the label when in serious doubt.",
        ),
    ),
    _faq(
        "no_label",
        FaqCategory.PRODUCT,
        30,
        ("¿Y si el producto no tiene etiqueta?", "What if the product has no label?"),
        (
            "Hoy funciona sobre la etiqueta de ingredientes. Cuando no hay etiqueta, como en "
            "productos a granel, fruta suelta o un plato de restaurante, todavía no hay nada "
            "que leer.",
            "Today it works on the ingredient label. Without one, as with bulk goods, loose "
            "fruit or a restaurant dish, there is nothing to read yet.",
        ),
    ),
    _faq(
        "spanish_labels",
        FaqCategory.PRODUCT,
        40,
        ("¿Funciona con etiquetas en español?", "Does it work with Spanish labels?"),
        (
            "Sí. Está pensada para etiquetas en español y para los productos que encuentras en "
            "Colombia.",
            "Yes. It is built for Spanish labels and the products you find in Colombia.",
        ),
    ),
    _faq(
        "offline",
        FaqCategory.OFFLINE,
        50,
        ("¿Funciona sin internet?", "Does it work offline?"),
        (
            "Sí. Puedes registrar y consultar tu diario aunque te quedes sin señal. Cuando "
            "vuelves a tener conexión, todo se sincroniza solo.",
            "Yes. You can log and check your diary without signal. When you are back online, "
            "everything syncs by itself.",
        ),
    ),
    _faq(
        "conditions",
        FaqCategory.PRODUCT,
        60,
        (
            "¿Solo funciona para las tres condiciones?",
            "Does it only work for three conditions?",
        ),
        (
            "Hoy está afinada para celiaquía, diabetes tipo 2 e intolerancia a la lactosa, las "
            "restricciones con las que arrancamos. Más condiciones están en el roadmap.",
            "Today it is tuned for coeliac disease, type 2 diabetes and lactose intolerance, "
            "the restrictions we started with. More conditions are on the roadmap.",
        ),
    ),
]


class Command(BaseCommand):
    help = "Seed the product catalog (idempotent; --sync rewrites seeded records)."

    def add_arguments(self, parser: Any) -> None:
        parser.add_argument(
            "--sync",
            action="store_true",
            help="Rewrite existing seeded features, plans, prices and FAQs with these values.",
        )

    @transaction.atomic
    def handle(self, *args: Any, sync: bool = False, **options: Any) -> None:
        profile, created = ProductProfile.objects.get_or_create(
            singleton_key="default", defaults=_profile_defaults()
        )
        if created:
            self._log("product", profile.slug, CatalogChangeLog.Action.CREATE)

        features: dict[str, CatalogFeature] = {}
        counts = {"features": 0, "plans": 0, "faqs": 0}
        for item in INITIAL_FEATURES:
            defaults = {key: value for key, value in item.items() if key != "code"}
            feature, was_created = self._upsert(
                CatalogFeature, item["code"], defaults, sync
            )
            features[item["code"]] = feature
            counts["features"] += was_created

        for item in _initial_plans():
            defaults = {
                key: value
                for key, value in item.items()
                if key not in ("code", "prices", "feature_codes")
            }
            plan, was_created = self._upsert(CatalogPlan, item["code"], defaults, sync)
            counts["plans"] += was_created
            if was_created or sync:
                plan.prices.all().delete()
                for price in item["prices"]:
                    CatalogPlanPrice.objects.create(plan=plan, **price)
                plan.plan_features.all().delete()
                for index, code in enumerate(item["feature_codes"]):
                    CatalogPlanFeature.objects.create(
                        plan=plan, feature=features[code], sort_order=index
                    )

        for item in INITIAL_FAQS:
            defaults = {key: value for key, value in item.items() if key != "code"}
            _, was_created = self._upsert(CatalogFaq, item["code"], defaults, sync)
            counts["faqs"] += was_created

        self.stdout.write(
            self.style.SUCCESS(
                f"Catalog seeded: profile {'created' if created else 'kept'}, "
                f"{counts['features']} features, {counts['plans']} plans and "
                f"{counts['faqs']} FAQs created{' (others rewritten)' if sync else ''}."
            )
        )

    def _upsert(self, model: Any, code: str, defaults: dict[str, Any], sync: bool):
        if sync:
            record, created = model.objects.update_or_create(
                code=code, defaults=defaults
            )
        else:
            record, created = model.objects.get_or_create(code=code, defaults=defaults)
        if created or sync:
            action = (
                CatalogChangeLog.Action.CREATE
                if created
                else CatalogChangeLog.Action.UPDATE
            )
            self._log(model.__name__.removeprefix("Catalog").lower(), code, action)
        return record, created

    @staticmethod
    def _log(resource_type: str, code: str, action: str) -> None:
        CatalogChangeLog.objects.create(
            actor_type=CatalogChangeLog.ActorType.SEED,
            actor_ref="seed_catalog",
            resource_type=resource_type,
            resource_code=code,
            action=action,
        )
