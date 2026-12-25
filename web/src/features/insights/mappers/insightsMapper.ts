import type {
  FavoritesShoppingList,
  FavoritesShoppingListBackend,
  GlycemicDay,
  GlycemicDayBackend,
  GlycemicSummary,
  GlycemicSummaryBackend,
  Streak,
  StreakBackend,
  WaterLog,
  WaterLogBackend,
  WeeklyDay,
  WeeklyDayBackend,
  WeeklySummary,
  WeeklySummaryBackend,
} from "@/features/insights/types/insights";

function finiteNumber(value: unknown, fallback = 0): number {
  const number = typeof value === "number" ? value : Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function nullableNumber(value: unknown): number | null {
  return value == null ? null : finiteNumber(value);
}

function mapWeeklyDay(b: WeeklyDayBackend): WeeklyDay {
  return {
    date: b.date,
    totalCalories: finiteNumber(b.total_calories),
    totalProtein: finiteNumber(b.total_protein),
    skinStatus: b.skin_status ?? null,
    glucoseMgDl: b.glucose_mg_dl ?? null,
  };
}

export function mapWeeklySummary(b: WeeklySummaryBackend): WeeklySummary {
  return {
    dateFrom: b.date_from,
    dateTo: b.date_to,
    days: (b.days ?? []).map(mapWeeklyDay),
    avgCalories: finiteNumber(b.avg_calories),
    avgProtein: finiteNumber(b.avg_protein),
    avgCarbs: finiteNumber(b.avg_carbs),
    avgFat: finiteNumber(b.avg_fat),
    avgFiber: finiteNumber(b.avg_fiber),
    daysOnTargetCalories: nullableNumber(b.days_on_target_calories),
    daysOnTargetProtein: nullableNumber(b.days_on_target_protein),
    daysLogged: finiteNumber(b.days_logged),
    currentStreak: finiteNumber(b.current_streak),
    alerts: b.alerts ?? [],
    skinAlert: b.skin_alert
      ? {
          daysCount: b.skin_alert.days_count,
          topFoods: b.skin_alert.top_foods ?? [],
          message: b.skin_alert.message,
        }
      : null,
    avgGlucose:
      b.avg_glucose == null ? null : finiteNumber(b.avg_glucose, 0),
  };
}

export function mapStreak(b: StreakBackend): Streak {
  return {
    currentStreak: finiteNumber(b.current_streak),
    longestStreak: finiteNumber(b.longest_streak),
    lastLogged: b.last_logged ?? null,
  };
}

function mapGlycemicDay(b: GlycemicDayBackend): GlycemicDay {
  return {
    date: b.date,
    // Backend sends null on days without data; the domain type is number.
    estimatedGl: finiteNumber(b.estimated_gl),
    classification: b.classification,
    totalCarbsG: finiteNumber(b.total_carbs_g),
    hasRecipeData: b.has_recipe_data,
  };
}

export function mapGlycemicSummary(b: GlycemicSummaryBackend): GlycemicSummary {
  return {
    days: (b.days ?? []).map(mapGlycemicDay),
    // Null when the week has no glycemic data — coalesce so the UI never calls
    // .toFixed() on null (was crashing InsightsPage for diabetic users).
    weeklyAvgGl: finiteNumber(b.weekly_avg_gl),
    weeklyClassification: b.weekly_classification,
    alert: b.alert ?? null,
  };
}

export function mapWaterLog(b: WaterLogBackend): WaterLog {
  return {
    id: finiteNumber(b.id),
    date: b.date,
    glasses: finiteNumber(b.glasses),
    goalReached: b.goal_reached,
    percentage: finiteNumber(b.percentage),
  };
}

export function mapFavoritesShoppingList(
  b: FavoritesShoppingListBackend,
): FavoritesShoppingList {
  return {
    recipesIncluded: (b.recipes_included ?? []).map((r) => ({
      id: r.id,
      name: r.name,
    })),
    ingredients: b.ingredients ?? [],
  };
}
