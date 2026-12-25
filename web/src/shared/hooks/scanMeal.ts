import type { CreateMealEntryPayload } from "@/features/diary/types/diary";
import type { Macros, Verdict } from "@/shared/types";

export type MealDraft = Omit<CreateMealEntryPayload, "mealType">;

const FOOD_NAME_MAX = 255;

const oneDecimal = (n: number): string => String(Math.round(n * 10) / 10);

/**
 * Turns a scan into a diary meal. The API stores whole kcal and macros with
 * one decimal and rejects anything finer, which labels often print.
 */
export function scanToMeal(
  name: string | null | undefined,
  macros: Macros,
): MealDraft {
  return {
    foodName: (name?.trim() || "Producto escaneado").slice(0, FOOD_NAME_MAX),
    estimatedCalories: Math.round(macros.kcal),
    proteinG: oneDecimal(macros.protein),
    carbsG: oneDecimal(macros.carbs),
    fatG: oneDecimal(macros.fat),
  };
}

export interface ScanConfirmation {
  title: string;
  description: string;
}

const CONFIRMATIONS: Partial<Record<Verdict, ScanConfirmation>> = {
  no: {
    title: "No es apto para ti",
    description:
      "Este producto tiene ingredientes que no te convienen. ¿Quieres registrarlo en tu diario de todas formas?",
  },
  caution: {
    title: "Consúmelo con cuidado",
    description:
      "Este producto puede no convenirte. ¿Quieres registrarlo en tu diario de todas formas?",
  },
  unknown: {
    title: "No pudimos verificarlo",
    description:
      "No sabemos si este producto es apto para ti. ¿Quieres registrarlo en tu diario de todas formas?",
  },
};

/** What to ask before logging a scan; null when the verdict needs no question. */
export function scanConfirmation(verdict: Verdict): ScanConfirmation | null {
  return CONFIRMATIONS[verdict] ?? null;
}
