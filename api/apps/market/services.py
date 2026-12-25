import logging
from datetime import timedelta

from django.db import transaction
from django.utils import timezone

from apps.diary.models import MealEntry
from apps.market.models import BaseFood, MarketItem, WeeklyMarket
from apps.recipes.models import RecipeFavorite

logger = logging.getLogger(__name__)


def get_week_start(reference_date=None):
    """Monday (ISO) of the week containing reference_date."""
    if reference_date is None:
        reference_date = timezone.localdate()
    return reference_date - timedelta(days=reference_date.weekday())


def base_foods_for_user(user):
    qs = BaseFood.objects.filter(is_active=True)
    if user.is_celiaca:
        qs = qs.filter(is_sin_tacc=True)
    if user.is_diabetica:
        qs = qs.filter(is_bajo_ig=True)
    if user.is_lactosa:
        qs = qs.filter(is_sin_lactosa=True)
    return qs


def get_market_item_for_user(*, user, item_id):
    """One of ``user``'s items, or ``None``; another user's item never matches."""
    return MarketItem.objects.filter(pk=item_id, market__user=user).first()


def _existing_names(market) -> set:
    return {n.lower() for n in market.items.values_list("name", flat=True)}


@transaction.atomic
def regenerate_weekly_market(user, force: bool = False) -> WeeklyMarket:
    """
    Return the current week's market for `user`.

    - If the market does not exist, create + populate it.
    - If it exists and force=False, return it untouched.
    - If force=True, wipe items and repopulate.
    """
    week_start = get_week_start()
    market, created = WeeklyMarket.objects.get_or_create(
        user=user, week_start=week_start
    )

    if not created and not force:
        return market

    market.items.all().delete()

    for base_food in base_foods_for_user(user):
        MarketItem.objects.create(
            market=market,
            base_food=base_food,
            name=base_food.name,
            unit=base_food.default_unit,
            source=MarketItem.SOURCE_BASE,
        )

    seen = _existing_names(market)

    for fav in RecipeFavorite.objects.filter(user=user).select_related("recipe"):
        for ingredient in fav.recipe.ingredients or []:
            if not isinstance(ingredient, str):
                continue
            key = ingredient.strip().lower()
            if not key or key in seen:
                continue
            MarketItem.objects.create(
                market=market,
                name=ingredient.strip(),
                source=MarketItem.SOURCE_FAVORITE,
            )
            seen.add(key)

    seven_days_ago = timezone.localdate() - timedelta(days=7)
    recent_foods = (
        MealEntry.objects.filter(day_log__user=user, day_log__date__gte=seven_days_ago)
        .values_list("food_name", flat=True)
        .distinct()
    )
    for food_name in recent_foods:
        if not food_name:
            continue
        key = food_name.strip().lower()
        if not key or key in seen:
            continue
        MarketItem.objects.create(
            market=market,
            name=food_name.strip(),
            source=MarketItem.SOURCE_DIARY,
        )
        seen.add(key)

    logger.info(
        "market.regenerated",
        extra={
            "user_id": user.id,
            "week_start": str(week_start),
            "force": force,
            "items": market.items.count(),
        },
    )
    return market
