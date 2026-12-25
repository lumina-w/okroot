import type { MealSlot } from "@/shared/types";

const MEAL_SHARE_PCT = { desayuno: 28, almuerzo: 36, cena: 26 } as const;

/** Returns the goal only when it can be compared against (positive, finite). */
export function usableGoal(goal: number | null | undefined): number | null {
  return goal != null && Number.isFinite(goal) && goal > 0 ? goal : null;
}

/** Percentage of the goal already consumed, capped at 100. */
export function goalPct(value: number, goal: number): number {
  return Math.min((value / goal) * 100, 100);
}

/**
 * Splits the daily target across the four meals. The snack takes the remainder
 * (10%), so the rounded parts always add up to the daily target.
 */
export function splitDailyCalories(
  target: number | null,
): Record<MealSlot, number> | null {
  if (target == null) return null;
  const share = (pct: number) => Math.round((target * pct) / 100);
  const desayuno = share(MEAL_SHARE_PCT.desayuno);
  const almuerzo = share(MEAL_SHARE_PCT.almuerzo);
  const cena = share(MEAL_SHARE_PCT.cena);
  return {
    desayuno,
    almuerzo,
    cena,
    snack: target - desayuno - almuerzo - cena,
  };
}
