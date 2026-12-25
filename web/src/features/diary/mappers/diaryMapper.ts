import type {
  CreateMealEntryPayload,
  DailyHealthLog,
  DailyHealthLogBackend,
  DayLog,
  DayLogBackend,
  HealthWeek,
  HealthWeekBackend,
  MealEntry,
  MealEntryBackend,
  SaveHealthLogPayload,
  UpdateMealEntryPayload,
  WeekSummary,
  WeekSummaryBackend,
} from "@/features/diary/types/diary";

export function mapMealEntry(b: MealEntryBackend): MealEntry {
  return {
    id: b.id,
    date: b.date,
    mealType: b.meal_type,
    foodName: b.food_name,
    quantity: b.quantity ?? null,
    unit: b.unit ?? null,
    estimatedCalories: b.estimated_calories ?? null,
    proteinG: b.protein_g ?? null,
    carbsG: b.carbs_g ?? null,
    fatG: b.fat_g ?? null,
    fiberG: b.fiber_g ?? null,
    recipe: b.recipe ?? null,
    notes: b.notes ?? null,
    idempotencyKey: b.idempotency_key ?? null,
    syncedAt: b.synced_at ?? null,
  };
}

export function mapDayLog(b: DayLogBackend): DayLog {
  return {
    id: b.id,
    date: b.date,
    entries: b.entries.map(mapMealEntry),
    totalCalories: b.total_calories,
    totalProtein: b.total_protein,
    totalCarbs: b.total_carbs,
    totalFat: b.total_fat,
    totalFiber: b.total_fiber,
  };
}

export function mapHealthLog(b: DailyHealthLogBackend): DailyHealthLog {
  return {
    id: b.id,
    date: b.date,
    skinStatus: b.skin_status ?? null,
    glucoseMgDl: b.glucose_mg_dl == null ? null : Number(b.glucose_mg_dl),
    energyLevel: b.energy_level ?? null,
    notes: b.notes ?? null,
    createdAt: b.created_at,
    updatedAt: b.updated_at,
  };
}

export function mapWeekSummary(b: WeekSummaryBackend): WeekSummary {
  return {
    days: b.days.map((d) => ({
      date: d.date,
      totalCalories: d.total_calories,
      totalProtein: d.total_protein,
      totalCarbs: d.total_carbs,
      totalFat: d.total_fat,
      totalFiber: d.total_fiber,
      entriesCount: d.entries_count,
    })),
  };
}

export function mapHealthWeek(b: HealthWeekBackend): HealthWeek {
  return {
    days: b.days.map(mapHealthLog),
    avgGlucose: b.avg_glucose ?? null,
  };
}

export function mealEntryToBackend(
  p: CreateMealEntryPayload | UpdateMealEntryPayload,
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (p.mealType !== undefined) out.meal_type = p.mealType;
  if (p.foodName !== undefined) out.food_name = p.foodName;
  if (p.quantity !== undefined) out.quantity = p.quantity;
  if (p.unit !== undefined) out.unit = p.unit;
  if (p.date !== undefined) out.date = p.date;
  if (p.estimatedCalories !== undefined)
    out.estimated_calories = p.estimatedCalories;
  if (p.proteinG !== undefined) out.protein_g = p.proteinG;
  if (p.carbsG !== undefined) out.carbs_g = p.carbsG;
  if (p.fatG !== undefined) out.fat_g = p.fatG;
  if (p.fiberG !== undefined) out.fiber_g = p.fiberG;
  if (p.recipe !== undefined) out.recipe = p.recipe;
  if (p.notes !== undefined) out.notes = p.notes;
  return out;
}

export function healthLogPayloadToBackend(
  p: SaveHealthLogPayload,
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (p.date !== undefined) out.date = p.date;
  if (p.skinStatus !== undefined) out.skin_status = p.skinStatus;
  if (p.glucoseMgDl !== undefined) out.glucose_mg_dl = p.glucoseMgDl;
  if (p.energyLevel !== undefined) out.energy_level = p.energyLevel;
  if (p.notes !== undefined) out.notes = p.notes;
  return out;
}

/* ── Re-exported shared utilities (kept for backward compat) ── */

export {
  todayIsoDate,
  addDaysIso,
  mondayOfIso,
  isCurrentWeek,
} from "@/shared/lib/dateUtils";
export { mealSlotFromType } from "@/shared/lib/constants";

/* ── UI ↔ backend meal type mapping ─────────────────────────── */

import type { MealType } from "@/features/diary/types/diary";
import type { MealSlot } from "@/shared/types";

const MEAL_FROM_UI: Record<MealSlot, MealType> = {
  desayuno: "breakfast",
  almuerzo: "lunch",
  cena: "dinner",
  snack: "snack",
};

export function mealTypeFromSlot(s: MealSlot): MealType {
  return MEAL_FROM_UI[s];
}
