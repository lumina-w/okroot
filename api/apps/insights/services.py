from datetime import date, timedelta
from decimal import Decimal

from django.db.models import Count
from django.utils import timezone

from apps.diary.models import DailyHealthLog, DayLog, MealEntry
from apps.recipes.models import RecipeFavorite
from apps.users.utils import macro_targets_for_user

ZERO = Decimal("0.0")

# Share of the daily target that already counts as an on-target day.
CALORIES_ON_TARGET_SHARE = 0.85
PROTEIN_ON_TARGET_SHARE = 0.80


def _resolve_week_range(week_start: date | None = None) -> tuple[date, date]:
    if week_start is not None:
        return week_start, week_start + timedelta(days=6)
    today = timezone.localdate()
    return today - timedelta(days=6), today


def _days_reaching(days, field, target, share) -> int | None:
    """Days that reached ``share`` of ``target``; None when the user has none."""
    if not target:
        return None
    return sum(1 for d in days if d[field] >= target * share)


def get_weekly_summary(user, week_start: date | None = None):
    start_date, end_date = _resolve_week_range(week_start)

    day_logs = {
        dl.date: dl
        for dl in DayLog.objects.prefetch_related("entries__recipe").filter(
            user=user, date__range=(start_date, end_date)
        )
    }
    health_logs = {
        hl.date: hl
        for hl in DailyHealthLog.objects.filter(
            user=user, date__range=(start_date, end_date)
        )
    }

    days = []
    _internal = []

    for offset in range(7):
        current_date = start_date + timedelta(days=offset)
        dl = day_logs.get(current_date)
        hl = health_logs.get(current_date)

        if dl:
            calories = dl.total_calories
            protein = float(dl.total_protein)
            carbs = float(dl.total_carbs)
            fat = float(dl.total_fat)
            fiber = float(dl.total_fiber)
            n_entries = dl.entries.count()
        else:
            calories = 0
            protein = carbs = fat = fiber = 0.0
            n_entries = 0

        glucose = (
            float(hl.glucose_mg_dl) if hl and hl.glucose_mg_dl is not None else None
        )
        skin = hl.skin_status if hl else None

        days.append(
            {
                "date": current_date,
                "total_calories": calories,
                "total_protein": protein,
                "skin_status": skin,
                "glucose_mg_dl": glucose,
            }
        )
        _internal.append(
            {
                "calories": calories,
                "protein": protein,
                "carbs": carbs,
                "fat": fat,
                "fiber": fiber,
                "n_entries": n_entries,
            }
        )

    avg_calories = sum(d["calories"] for d in _internal) / 7
    avg_protein = sum(d["protein"] for d in _internal) / 7
    avg_carbs = sum(d["carbs"] for d in _internal) / 7
    avg_fat = sum(d["fat"] for d in _internal) / 7
    avg_fiber = sum(d["fiber"] for d in _internal) / 7

    calorie_target = user.daily_calorie_target
    macro_targets = macro_targets_for_user(user)
    protein_target = macro_targets["protein_g"] if macro_targets else None
    days_on_target_calories = _days_reaching(
        _internal, "calories", calorie_target, CALORIES_ON_TARGET_SHARE
    )
    days_on_target_protein = _days_reaching(
        _internal, "protein", protein_target, PROTEIN_ON_TARGET_SHARE
    )
    days_logged = sum(1 for d in _internal if d["n_entries"] > 0)

    glucose_values = [
        d["glucose_mg_dl"] for d in days if d["glucose_mg_dl"] is not None
    ]
    avg_glucose = (
        round(sum(glucose_values) / len(glucose_values), 1) if glucose_values else None
    )

    streak_data = get_streak(user)

    # --- Alerts ---
    alerts = []

    if protein_target and avg_protein < protein_target * PROTEIN_ON_TARGET_SHARE:
        alerts.append(
            f"Esta semana tu proteína promedio fue {round(avg_protein)}g/día. "
            f"La meta es {protein_target}g."
        )
    if days_logged < 4:
        alerts.append(
            f"Solo registraste {days_logged} de 7 días esta semana. Registrar cada día "
            "te da mejor visión de tu progreso."
        )
    if calorie_target and avg_calories < calorie_target * 0.70:
        alerts.append(
            "Tu ingesta calórica estuvo muy por debajo de tu meta esta semana."
        )
    elif calorie_target and avg_calories > calorie_target * 1.20:
        alerts.append("Tu ingesta calórica superó tu meta en más del 20% esta semana.")
    if user.is_diabetica:
        high_carb = MealEntry.objects.filter(
            day_log__user=user,
            day_log__date__range=(start_date, end_date),
            carbs_g__gt=50,
        ).exists()
        if high_carb:
            alerts.append(
                "Detectamos comidas con más de 50g de carbohidratos en una porción. "
                "Revisá el módulo glucémico."
            )

    # --- Skin alert ---
    bad_skin_days = [d for d in days if d["skin_status"] in ("moderate", "severe")]
    skin_alert = None
    if len(bad_skin_days) >= 3:
        bad_dates = [d["date"] for d in bad_skin_days]
        top_entries = (
            MealEntry.objects.filter(
                day_log__user=user,
                day_log__date__in=bad_dates,
            )
            .values("food_name")
            .annotate(count=Count("food_name"))
            .order_by("-count")[:3]
        )
        top_foods = [e["food_name"] for e in top_entries]
        foods_str = ", ".join(top_foods) if top_foods else "sin datos suficientes"
        skin_alert = {
            "days_count": len(bad_skin_days),
            "top_foods": top_foods,
            "message": (
                f"Tuviste {len(bad_skin_days)} días con piel moderada o severa esta semana. "
                f"Los alimentos más frecuentes en esos días: {foods_str}."
            ),
        }
        alerts.append(skin_alert["message"])

    result = {
        "date_from": start_date,
        "date_to": end_date,
        "days": days,
        "avg_calories": round(avg_calories, 1),
        "avg_protein": round(avg_protein, 1),
        "avg_carbs": round(avg_carbs, 1),
        "avg_fat": round(avg_fat, 1),
        "avg_fiber": round(avg_fiber, 1),
        "days_on_target_calories": days_on_target_calories,
        "days_on_target_protein": days_on_target_protein,
        "days_logged": days_logged,
        "current_streak": streak_data["current_streak"],
        "alerts": alerts,
        "skin_alert": skin_alert,
    }

    if user.is_diabetica:
        result["avg_glucose"] = avg_glucose

    return result


def get_streak(user):
    dates_with_entries = set(
        DayLog.objects.filter(user=user)
        .annotate(entry_count=Count("entries"))
        .filter(entry_count__gt=0)
        .values_list("date", flat=True)
    )

    if not dates_with_entries:
        return {"current_streak": 0, "longest_streak": 0, "last_logged": None}

    today = timezone.localdate()

    current_streak = 0
    check_date = today
    while check_date in dates_with_entries:
        current_streak += 1
        check_date -= timedelta(days=1)

    sorted_dates = sorted(dates_with_entries, reverse=True)

    longest_streak = 0
    run = 1
    for i in range(1, len(sorted_dates)):
        if (sorted_dates[i - 1] - sorted_dates[i]).days == 1:
            run += 1
        else:
            longest_streak = max(longest_streak, run)
            run = 1
    longest_streak = max(longest_streak, run)

    return {
        "current_streak": current_streak,
        "longest_streak": longest_streak,
        "last_logged": sorted_dates[0],
    }


def _classify_gl(gl_value):
    if gl_value < 80:
        return "low"
    elif gl_value <= 120:
        return "medium"
    return "high"


def get_glycemic_data(user, week_start: date | None = None):
    start_date, end_date = _resolve_week_range(week_start)

    day_logs = {
        dl.date: dl
        for dl in DayLog.objects.prefetch_related("entries__recipe").filter(
            user=user, date__range=(start_date, end_date)
        )
    }

    days = []
    total_gl = 0.0
    for offset in range(7):
        current_date = start_date + timedelta(days=offset)
        dl = day_logs.get(current_date)

        if dl and dl.entries.exists():
            gl_day = 0.0
            total_carbs = 0.0
            has_recipe_data = False
            for entry in dl.entries.all():
                carbs = float(entry.carbs_g or 0)
                if entry.recipe:
                    has_recipe_data = True
                    ig = 40 if entry.recipe.is_bajo_ig else 65
                else:
                    ig = 55
                gl_day += (ig * carbs) / 100
                total_carbs += carbs

            days.append(
                {
                    "date": current_date,
                    "estimated_gl": round(gl_day, 2),
                    "classification": _classify_gl(gl_day),
                    "total_carbs_g": round(total_carbs, 1),
                    "has_recipe_data": has_recipe_data,
                }
            )
            total_gl += gl_day
        else:
            days.append(
                {
                    "date": current_date,
                    "estimated_gl": 0.0,
                    "classification": "low",
                    "total_carbs_g": 0.0,
                    "has_recipe_data": False,
                }
            )

    weekly_avg_gl = round(total_gl / 7, 2)
    weekly_classification = _classify_gl(weekly_avg_gl)
    alert = None
    if weekly_avg_gl > 100:
        alert = (
            "Tu carga glucémica promedio esta semana fue alta. "
            "Revisá las porciones de carbohidratos."
        )

    return {
        "days": days,
        "weekly_avg_gl": weekly_avg_gl,
        "weekly_classification": weekly_classification,
        "alert": alert,
    }


def get_shopping_list(user):
    favorites = RecipeFavorite.objects.filter(user=user).select_related("recipe")
    recipes_included = []
    all_ingredients = []

    for fav in favorites:
        recipe = fav.recipe
        recipes_included.append({"id": recipe.id, "name": recipe.name})
        all_ingredients.extend(recipe.ingredients)

    deduplicated = sorted(set(all_ingredients))

    return {
        "recipes_included": recipes_included,
        "ingredients": deduplicated,
    }
