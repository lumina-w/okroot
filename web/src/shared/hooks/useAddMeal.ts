import { useDiary } from "@/features/diary/hooks/useDiary";
import { todayIsoDate } from "@/shared/lib/dateUtils";

/**
 * Provides the addMeal function for the current day.
 * Wraps the diary hook so recipes doesn't import from diary directly.
 */
export function useAddMeal() {
  return useDiary(todayIsoDate());
}
