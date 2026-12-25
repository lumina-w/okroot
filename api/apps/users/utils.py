import json

from django.http import HttpResponse


def axes_lockout_response(request, credentials):
    body = json.dumps(
        {
            "error": "Cuenta bloqueada temporalmente.",
            "detail": "Demasiados intentos fallidos. Intentá de nuevo en 10 minutos.",
        }
    )
    return HttpResponse(body, content_type="application/json", status=429)


ACTIVITY_MULTIPLIERS = {
    "sedentary": 1.2,
    "light": 1.375,
    "moderate": 1.55,
    "active": 1.725,
    "very_active": 1.9,
}


def calculate_tdee(weight_kg, height_cm, age, activity_level, sex="female"):
    """Mifflin-St Jeor equation. Returns TDEE as int (rounded)."""
    if sex == "female":
        bmr = (10 * weight_kg) + (6.25 * height_cm) - (5 * age) - 161
    else:
        bmr = (10 * weight_kg) + (6.25 * height_cm) - (5 * age) + 5
    multiplier = ACTIVITY_MULTIPLIERS.get(activity_level, 1.2)
    return round(bmr * multiplier)


def calculate_calorie_target(tdee, fit_goal):
    """Applies fit-goal offset to TDEE. reduce_fat never goes below 1200."""
    if fit_goal == "reduce_fat":
        return max(tdee - 300, 1200)
    if fit_goal == "build_muscle":
        return tdee + 250
    return tdee


PROTEIN_G_PER_KG = {"build_muscle": 1.8, "reduce_fat": 1.6}
DEFAULT_PROTEIN_G_PER_KG = 1.2
MIN_PROTEIN_SHARE = 0.15
MAX_PROTEIN_SHARE = 0.30
CARBS_SHARE = 0.50
CARBS_SHARE_DIABETES = 0.40
KCAL_PER_G_PROTEIN = 4
KCAL_PER_G_CARBS = 4
KCAL_PER_G_FAT = 9


def calculate_macro_targets(weight_kg, calorie_target, fit_goal, is_diabetica=False):
    """Daily protein, carbs and fat in grams, or None without the data for it.

    Protein scales with body weight within a share of the calories; fat takes
    the calories that protein and carbs leave.
    """
    if not weight_kg or not calorie_target or calorie_target <= 0:
        return None
    protein_kcal = (
        weight_kg
        * PROTEIN_G_PER_KG.get(fit_goal, DEFAULT_PROTEIN_G_PER_KG)
        * KCAL_PER_G_PROTEIN
    )
    protein_kcal = min(
        max(protein_kcal, calorie_target * MIN_PROTEIN_SHARE),
        calorie_target * MAX_PROTEIN_SHARE,
    )
    carbs_share = CARBS_SHARE_DIABETES if is_diabetica else CARBS_SHARE
    protein_g = round(protein_kcal / KCAL_PER_G_PROTEIN)
    carbs_g = round(calorie_target * carbs_share / KCAL_PER_G_CARBS)
    fat_kcal = (
        calorie_target - protein_g * KCAL_PER_G_PROTEIN - carbs_g * KCAL_PER_G_CARBS
    )
    return {
        "protein_g": protein_g,
        "carbs_g": carbs_g,
        "fat_g": round(fat_kcal / KCAL_PER_G_FAT),
    }


def macro_targets_for_user(user):
    return calculate_macro_targets(
        user.weight_kg,
        user.daily_calorie_target,
        user.fit_goal,
        is_diabetica=user.is_diabetica,
    )
