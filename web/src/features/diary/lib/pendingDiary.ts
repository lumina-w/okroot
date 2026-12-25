import {
  mapHealthLog,
  mapMealEntry,
} from "@/features/diary/mappers/diaryMapper";
import type {
  DailyHealthLog,
  DailyHealthLogBackend,
  DayLog,
  MealEntry,
  MealEntryBackend,
} from "@/features/diary/types/diary";
import type { PendingOp } from "@/shared/types/sync";

/**
 * Queued changes are drawn on top of the last known server data, never stored
 * with it, so they disappear by themselves once the queue is drained.
 */

/** Identifies a meal by its server id, its create's key, or both. */
export interface MealRef {
  backendId?: number;
  key?: string | null;
}

/** Temporary id of a meal that only exists in the queue. */
export const temporaryId = (opId: number): number => -opId;

/** Ops queued by earlier versions have no `op`: they are creates. */
const kindOf = (op: PendingOp): unknown => op.payload.op ?? "create";

/** Whether a queued op creates, edits or deletes that meal. */
export function targetsMeal(
  op: PendingOp,
  { backendId, key }: MealRef,
): boolean {
  if (kindOf(op) === "create") return !!key && op.idempotencyKey === key;
  return (
    (backendId !== undefined && op.payload.backend_id === backendId) ||
    (!!key && op.payload.entry_idempotency_key === key)
  );
}

/** Edits only: later ops of the meal depend on its create. */
export const editsMeal = (op: PendingOp, ref: MealRef): boolean =>
  kindOf(op) === "update" && targetsMeal(op, ref);

const refOf = (meal: MealEntry): MealRef => ({
  backendId: meal.id,
  key: meal.idempotencyKey,
});

const MEAL_FIELDS = {
  date: "date",
  meal_type: "mealType",
  food_name: "foodName",
  quantity: "quantity",
  unit: "unit",
  estimated_calories: "estimatedCalories",
  protein_g: "proteinG",
  carbs_g: "carbsG",
  fat_g: "fatG",
  fiber_g: "fiberG",
  recipe: "recipe",
  notes: "notes",
} as const satisfies Partial<Record<keyof MealEntryBackend, keyof MealEntry>>;

/** Applies the fields a snake_case payload carries; the rest stay as they are. */
export function patchMeal(
  meal: MealEntry,
  payload: Record<string, unknown>,
): MealEntry {
  const mapped = mapMealEntry(payload as unknown as MealEntryBackend);
  const changes = Object.entries(MEAL_FIELDS)
    .filter(([field]) => field in payload)
    .map(([, name]) => [name, mapped[name]]);
  return { ...meal, ...Object.fromEntries(changes) };
}

export function mealFromCreateOp(
  id: number,
  op: Pick<PendingOp, "idempotencyKey" | "payload">,
): MealEntry {
  return mapMealEntry({
    ...(op.payload as unknown as MealEntryBackend),
    id: temporaryId(id),
    idempotency_key: op.idempotencyKey,
    synced_at: null,
  });
}

function sum(entries: MealEntry[], field: keyof MealEntry): number {
  return entries.reduce((total, e) => total + (Number(e[field]) || 0), 0);
}

export function dayLogOf(
  date: string,
  entries: MealEntry[],
  rest: Partial<DayLog> = {},
): DayLog {
  return {
    ...rest,
    date,
    entries,
    totalCalories: sum(entries, "estimatedCalories"),
    totalProtein: sum(entries, "proteinG").toFixed(1),
    totalCarbs: sum(entries, "carbsG").toFixed(1),
    totalFat: sum(entries, "fatG").toFixed(1),
    totalFiber: sum(entries, "fiberG").toFixed(1),
  };
}

/** Safe to repeat: applying the same ops twice gives the same day. */
export function applyPendingMeals(day: DayLog, ops: PendingOp[]): DayLog {
  let entries = day.entries;
  for (const op of ops) {
    if (op.type !== "meal" || op.id === undefined) continue;
    const kind = kindOf(op);
    if (kind === "create") {
      const known = entries.some((e) => e.idempotencyKey === op.idempotencyKey);
      if (!known && op.payload.date === day.date)
        entries = [...entries, mealFromCreateOp(op.id, op)];
    } else if (entries.some((e) => targetsMeal(op, refOf(e)))) {
      entries =
        kind === "delete"
          ? entries.filter((e) => !targetsMeal(op, refOf(e)))
          : entries.map((e) =>
              targetsMeal(op, refOf(e)) ? patchMeal(e, op.payload) : e,
            );
    }
  }
  return entries === day.entries ? day : dayLogOf(day.date, entries, day);
}

const HEALTH_FIELDS = {
  skin_status: "skinStatus",
  glucose_mg_dl: "glucoseMgDl",
  energy_level: "energyLevel",
  notes: "notes",
} as const satisfies Partial<
  Record<keyof DailyHealthLogBackend, keyof DailyHealthLog>
>;

/** Applies a snake_case health payload; a day with no log gets a temporary one. */
export function patchHealthLog(
  log: DailyHealthLog | null,
  date: string,
  opId: number,
  payload: Record<string, unknown>,
): DailyHealthLog {
  const now = new Date().toISOString();
  const mapped = mapHealthLog({
    ...payload,
    id: temporaryId(opId),
    date,
    created_at: now,
    updated_at: now,
  });
  const changes = Object.entries(HEALTH_FIELDS)
    .filter(([field]) => field in payload)
    .map(([, name]) => [name, mapped[name]]);
  return { ...(log ?? mapped), ...Object.fromEntries(changes) };
}

export function applyPendingHealth(
  log: DailyHealthLog | null,
  date: string,
  ops: PendingOp[],
): DailyHealthLog | null {
  return ops
    .filter((op) => op.type === "health" && op.payload.date === date)
    .reduce<DailyHealthLog | null>(
      (current, op) => patchHealthLog(current, date, op.id ?? 0, op.payload),
      log,
    );
}
