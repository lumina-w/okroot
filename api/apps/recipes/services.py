from datetime import timedelta
from decimal import Decimal

from django.db import transaction
from django.db.models import TextField
from django.db.models.functions import Cast
from django.utils import timezone

from apps.recipes.models import Recipe, RecipeFavorite, ShoppingListItem

# Maps a dietary-restriction token (accent-insensitive) to the boolean Recipe
# field that must be True for the recipe to be safe. Used by /recommend/.
RESTRICTION_FILTERS = {
    "celiaco": "is_sin_tacc",
    "celíaco": "is_sin_tacc",
    "sin_tacc": "is_sin_tacc",
    "diabetico": "is_sin_azucar",
    "diabético": "is_sin_azucar",
    "sin_azucar": "is_sin_azucar",
    "lactosa": "is_sin_lactosa",
    "intolerante_lactosa": "is_sin_lactosa",
    "sin_lactosa": "is_sin_lactosa",
}

# Maps a macro preference token to an ORM lookup applied to the queryset.
MACRO_FILTERS = {
    "high_protein": ("carbs_g__lt", Decimal("30")),
    "low_carb": ("carbs_g__lt", Decimal("25")),
    "high_fiber": ("fiber_g__gte", Decimal("6")),
}

# Default number of recommendations returned by /recommend/.
RECOMMEND_LIMIT = 5

_CATEGORY_MAP = {
    "proteínas": [
        "pollo",
        "huevo",
        "clara",
        "atún",
        "salmón",
        "trucha",
        "pavo",
        "res",
        "cerdo",
        "tofu",
        "carne",
        "filete",
        "pechuga",
        "lomo",
        "bife",
        "mero",
        "calamar",
        "langostino",
        "sardina",
    ],
    "verduras": [
        "espinaca",
        "brócoli",
        "zanahoria",
        "tomate",
        "cebolla",
        "ajo",
        "calabacín",
        "zucchini",
        "col",
        "coliflor",
        "champiñón",
        "espárrago",
        "choclo",
        "boniato",
        "pimiento",
        "pepino",
        "lechuga",
        "rúcula",
        "apio",
        "remolacha",
    ],
    "carbohidratos": [
        "quinua",
        "quinoa",
        "arroz",
        "batata",
        "camote",
        "papa",
        "avena",
        "lenteja",
        "pan",
        "pasta",
        "harina",
        "garbanzo",
        "poroto",
        "chaucha",
    ],
    "grasas": [
        "aguacate",
        "palta",
        "aceite",
        "ghee",
        "almendra",
        "nuez",
        "mantequilla",
        "manteca",
        "tahini",
        "maní",
        "semilla",
    ],
}
_CATEGORY_ORDER = ["proteínas", "verduras", "carbohidratos", "grasas", "otros"]


def _categorize(ingredient: str) -> str:
    lower = ingredient.lower()
    for category, keywords in _CATEGORY_MAP.items():
        if any(kw in lower for kw in keywords):
            return category
    return "otros"


def get_shopping_list_for_user(*, user) -> dict:
    from apps.diary.models import MealEntry

    # 1. Ingredients from favorites
    favorites = list(RecipeFavorite.objects.filter(user=user).select_related("recipe"))
    raw = []
    for fav in favorites:
        raw.extend(fav.recipe.ingredients or [])

    # 2. Ingredients from diary entries in the last 7 days that reference a recipe
    start_date = timezone.localdate() - timedelta(days=6)
    favorite_recipe_ids = {fav.recipe_id for fav in favorites}
    diary_recipe_ids = (
        set(
            MealEntry.objects.filter(
                day_log__user=user,
                day_log__date__gte=start_date,
                recipe__isnull=False,
            ).values_list("recipe_id", flat=True)
        )
        - favorite_recipe_ids
    )
    for recipe in Recipe.objects.filter(pk__in=diary_recipe_ids):
        raw.extend(recipe.ingredients or [])

    # 3. Deduplicate (case-insensitive, strip; preserve first-seen casing)
    seen: set[str] = set()
    deduped: list[str] = []
    for ing in raw:
        key = ing.strip().lower()
        if key not in seen:
            seen.add(key)
            deduped.append(ing.strip())

    # 4. Categorize
    categories: dict[str, list[str]] = {cat: [] for cat in _CATEGORY_ORDER}
    for ing in deduped:
        categories[_categorize(ing)].append(ing)

    return {
        "generated_at": timezone.now().isoformat(),
        "total_items": len(deduped),
        "categories": categories,
    }


def get_favorite_recipe_ids(*, user):
    return set(
        RecipeFavorite.objects.filter(user=user).values_list("recipe_id", flat=True)
    )


def favorite_recipe_for_user(*, user, recipe, idempotency_key=None):
    """
    Mark a recipe as favorite. Idempotent on (user, idempotency_key) or
    (user, recipe). Returns (favorite, created).
    """
    if idempotency_key is not None:
        existing = RecipeFavorite.objects.filter(
            user=user, idempotency_key=idempotency_key
        ).first()
        if existing is not None:
            return existing, False

    with transaction.atomic():
        favorite, created = RecipeFavorite.objects.get_or_create(
            user=user,
            recipe=recipe,
            defaults={
                "idempotency_key": idempotency_key,
                "synced_at": timezone.now() if idempotency_key is not None else None,
            },
        )
        if (
            not created
            and idempotency_key is not None
            and favorite.idempotency_key is None
        ):
            favorite.idempotency_key = idempotency_key
            favorite.synced_at = timezone.now()
            favorite.save(update_fields=["idempotency_key", "synced_at"])

    return favorite, created


def unfavorite_recipe_for_user(*, user, recipe_id):
    """Remove the favorite. Returns its pk, or ``None`` when there was none."""
    favorite = RecipeFavorite.objects.filter(user=user, recipe_id=recipe_id).first()
    if favorite is None:
        return None
    favorite_id = favorite.pk
    favorite.delete()
    return favorite_id


def get_available_recipes_for_user(*, user):
    recipes = Recipe.objects.filter(is_published=True)

    if user.is_celiaca:
        recipes = recipes.filter(is_sin_tacc=True)
    if user.is_lactosa:
        recipes = recipes.filter(is_sin_lactosa=True)
    if user.is_diabetica:
        recipes = recipes.filter(is_sin_azucar=True)
    if user.prefer_local_ingredients:
        recipes = recipes.filter(requires_specialty_ingredients=False)

    # Confirmed user triggers are stronger exclusions than the broad profile
    # flags above. Cast the JSON ingredient list to text so the same lookup
    # works with both SQLite development databases and PostgreSQL production.
    triggers = user.triggers.filter(confirmed=True).values_list(
        "ingredient_name", flat=True
    )
    recipes = recipes.annotate(_ingredients_text=Cast("ingredients", TextField()))
    for ingredient in triggers:
        ingredient = ingredient.strip()
        if ingredient:
            recipes = recipes.exclude(_ingredients_text__icontains=ingredient)

    return recipes


def recommend_recipes_for_user(
    *,
    user,
    restrictions=None,
    macros=None,
    difficulty=None,
    meal_type=None,
    limit=RECOMMEND_LIMIT,
):
    """Return the top ``limit`` recipes for a user, ranked by relevance.

    Starts from the recipes already safe for the user's profile
    (``get_available_recipes_for_user`` enforces the user's own conditions)
    and narrows further with the explicit query filters:

    - ``restrictions``: AND logic — every requested restriction must hold.
    - ``macros``: AND logic — e.g. ``high_protein`` keeps recipes under 30g
      carbs per portion.
    - ``difficulty`` / ``meal_type``: exact match when provided.

    Relevance = most protein-dense, then most fiber, then quickest to cook.
    """
    recipes = get_available_recipes_for_user(user=user)

    for token in restrictions or []:
        recipes = recipes.filter(**{RESTRICTION_FILTERS[token]: True})

    for token in macros or []:
        lookup, value = MACRO_FILTERS[token]
        recipes = recipes.filter(**{lookup: value})

    if difficulty:
        recipes = recipes.filter(difficulty=difficulty)
    if meal_type:
        recipes = recipes.filter(meal_type=meal_type)

    recipes = recipes.order_by("-protein_g", "-fiber_g", "prep_time_min", "id")
    return list(recipes[:limit])


# ---------------------------------------------------------------------------
# Persisted shopping list (ShoppingListItem)
#
# Net-new feature, independent of get_shopping_list_for_user() above. Rotation
# is client-side: these functions store is_rotative / rotation_index verbatim
# and never rotate. Reused by the REST endpoints and the sync "shopping"
# handler. Idempotency lives here per CLAUDE.md: (user, idempotency_key).
# ---------------------------------------------------------------------------


def get_shopping_items_for_user(*, user):
    """All shopping-list items owned by ``user``."""
    return ShoppingListItem.objects.filter(user=user)


def get_shopping_item_for_user(*, user, backend_id=None, idempotency_key=None):
    """
    Locate one of ``user``'s items by ``backend_id`` (pk) first, falling back
    to ``idempotency_key``. Returns the item or ``None``. Always scoped to the
    user — never returns another user's row.
    """
    qs = ShoppingListItem.objects.filter(user=user)
    if backend_id is not None:
        return qs.filter(pk=backend_id).first()
    if idempotency_key is not None:
        return qs.filter(idempotency_key=idempotency_key).first()
    return None


def create_shopping_item_for_user(*, user, validated_data, idempotency_key):
    """
    Create a shopping-list item. Idempotent on (user, idempotency_key): a
    replay returns the existing row instead of duplicating. Returns
    ``(item, created)``.
    """
    existing = ShoppingListItem.objects.filter(
        user=user, idempotency_key=idempotency_key
    ).first()
    if existing is not None:
        return existing, False

    with transaction.atomic():
        item, created = ShoppingListItem.objects.get_or_create(
            user=user,
            idempotency_key=idempotency_key,
            defaults=validated_data,
        )
    return item, created


def update_shopping_item_for_user(*, user, item, validated_data):
    """Apply only the present fields to ``item``. ``idempotency_key`` is
    immutable and never updated here."""
    if not validated_data:
        return item
    for field, value in validated_data.items():
        setattr(item, field, value)
    item.save(update_fields=[*validated_data.keys(), "updated_at"])
    return item


def delete_shopping_item_for_user(*, user, item):
    """Hard delete. Idempotent: ``item=None`` (already gone) is a no-op."""
    if item is not None:
        item.delete()


def filter_recipes(*, recipes, user, filters):
    if "meal_type" in filters:
        recipes = recipes.filter(meal_type=filters["meal_type"])
    if "min_protein" in filters:
        recipes = recipes.filter(protein_g__gte=filters["min_protein"])
    if "max_prep" in filters:
        recipes = recipes.filter(prep_time_min__lte=filters["max_prep"])
    if "difficulty" in filters:
        recipes = recipes.filter(difficulty=filters["difficulty"])
    if filters.get("bajo_ig") is True:
        recipes = recipes.filter(is_bajo_ig=True)
    if filters.get("favorites") is True:
        recipes = recipes.filter(favorited_by__user=user)
    if filters.get("local_only") is True:
        recipes = recipes.filter(requires_specialty_ingredients=False)

    return recipes.distinct()
