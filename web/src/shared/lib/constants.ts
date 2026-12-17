/* Centralized backend ⇄ UI label maps for enums returned by the API.
 *
 * The forward maps go backend code → user-facing Spanish label.
 * The reverse maps go user-facing Spanish label → backend code, useful
 * when a form stores labels (e.g. <select>) and needs to be POSTed.
 */

export const FIT_GOAL_MAP: Record<string, string> = {
  none: "Sin objetivo específico",
  reduce_fat: "Bajar de peso",
  build_muscle: "Ganar músculo",
  maintain: "Mantener peso",
};

// Codes must match the backend ChoiceField in apps/users/models.py.
export const ACTIVITY_LEVEL_MAP: Record<string, string> = {
  sedentary: "Sedentaria (poco movimiento)",
  light: "Ligeramente activa (1-3 días/semana)",
  moderate: "Moderadamente activa (3-5 días/semana)",
  active: "Activa (6-7 días/semana)",
  very_active: "Muy activa (deporte intenso)",
};

export const FIT_GOAL_REVERSE: Record<string, string> = Object.fromEntries(
  Object.entries(FIT_GOAL_MAP).map(([k, v]) => [v, k]),
);

export const ACTIVITY_LEVEL_REVERSE: Record<string, string> =
  Object.fromEntries(
    Object.entries(ACTIVITY_LEVEL_MAP).map(([k, v]) => [v, k]),
  );

/* ── Diary meal types ─────────────────────────────────────── */

import type { MealSlot, MealType, RecipeDifficulty } from "@/shared/types";

export const MEAL_TYPE_LABEL: Record<MealType, string> = {
  breakfast: "Desayuno",
  lunch: "Almuerzo",
  dinner: "Cena",
  snack: "Snack",
};

export const MEAL_TYPE_EMOJI: Record<MealType, string> = {
  breakfast: "🌅",
  lunch: "🍽️",
  dinner: "🌙",
  snack: "🥜",
};

/** Bridge for legacy surfaces that still use Spanish slot codes. */
export const MEAL_SLOT_TO_TYPE: Record<MealSlot, MealType> = {
  desayuno: "breakfast",
  almuerzo: "lunch",
  cena: "dinner",
  snack: "snack",
};

export function mealSlotFromType(type: MealType): MealSlot {
  return (
    (Object.entries(MEAL_SLOT_TO_TYPE) as [MealSlot, MealType][]).find(
      ([, v]) => v === type,
    )?.[0] ?? "almuerzo"
  );
}

/* ── Recipes ──────────────────────────────────────────────── */

export const RECIPE_DIFFICULTY_LABEL: Record<RecipeDifficulty, string> = {
  easy: "Fácil",
  medium: "Medio",
};

export const RECIPE_MEAL_TYPE_EMOJI: Record<MealType, string> = {
  breakfast: "🥣",
  lunch: "🥗",
  dinner: "🍽️",
  snack: "🍎",
};
