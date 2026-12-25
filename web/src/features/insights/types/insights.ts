export type Classification = "low" | "medium" | "high";
export type SkinStatusValue = "clear" | "mild" | "moderate" | "severe";

/* ── Backend snake_case ─────────────────────────────────────── */

export interface WeeklyDayBackend {
  date: string;
  total_calories: number;
  total_protein: number;
  skin_status?: SkinStatusValue | null;
  glucose_mg_dl?: number | null;
}

export interface WeeklySummaryBackend {
  date_from: string;
  date_to: string;
  days: WeeklyDayBackend[];
  avg_calories: number;
  avg_protein: number;
  avg_carbs: number;
  avg_fat: number;
  avg_fiber: number;
  /** Null when the user has no target. */
  days_on_target_calories: number | null;
  days_on_target_protein: number | null;
  days_logged: number;
  current_streak: number;
  alerts: string[];
  skin_alert?: {
    days_count: number;
    top_foods: string[];
    message: string;
  } | null;
  avg_glucose?: number | null;
}

export interface StreakBackend {
  current_streak: number;
  longest_streak: number;
  last_logged?: string | null;
}

export interface GlycemicDayBackend {
  date: string;
  estimated_gl: number;
  classification: Classification;
  total_carbs_g: number;
  has_recipe_data: boolean;
}

export interface GlycemicSummaryBackend {
  days: GlycemicDayBackend[];
  weekly_avg_gl: number;
  weekly_classification: Classification;
  alert?: string | null;
}

export interface WaterLogBackend {
  id: number;
  date: string;
  glasses: number;
  goal_reached: boolean;
  percentage: number;
}

/**
 * Shopping list derived from favorited recipes' ingredients
 * (GET /insights/shopping-list/). No relation to plan/subscription, no date
 * filter — unlike the rest of insights/.
 */
export interface FavoritesShoppingListRecipeBackend {
  id: number;
  name: string;
}

export interface FavoritesShoppingListBackend {
  recipes_included: FavoritesShoppingListRecipeBackend[];
  ingredients: string[];
}

/* ── Frontend camelCase ─────────────────────────────────────── */

export interface WeeklyDay {
  date: string;
  totalCalories: number;
  totalProtein: number;
  skinStatus?: SkinStatusValue | null;
  glucoseMgDl?: number | null;
}

export interface SkinAlert {
  daysCount: number;
  topFoods: string[];
  message: string;
}

export interface WeeklySummary {
  dateFrom: string;
  dateTo: string;
  days: WeeklyDay[];
  avgCalories: number;
  avgProtein: number;
  avgCarbs: number;
  avgFat: number;
  avgFiber: number;
  daysOnTargetCalories: number | null;
  daysOnTargetProtein: number | null;
  daysLogged: number;
  currentStreak: number;
  alerts: string[];
  skinAlert?: SkinAlert | null;
  avgGlucose?: number | null;
}

export interface Streak {
  currentStreak: number;
  longestStreak: number;
  lastLogged?: string | null;
}

export interface GlycemicDay {
  date: string;
  estimatedGl: number;
  classification: Classification;
  totalCarbsG: number;
  hasRecipeData: boolean;
}

export interface GlycemicSummary {
  days: GlycemicDay[];
  weeklyAvgGl: number;
  weeklyClassification: Classification;
  alert?: string | null;
}

export interface WaterLog {
  id: number;
  date: string;
  glasses: number;
  goalReached: boolean;
  percentage: number;
}

export interface FavoritesShoppingListRecipe {
  id: number;
  name: string;
}

export interface FavoritesShoppingList {
  recipesIncluded: FavoritesShoppingListRecipe[];
  ingredients: string[];
}

/* ── UI helpers ──────────────────────────────────────────────── */

export type AlertSeverity = "red" | "yellow" | "orange" | "blue";

export function getAlertColor(alert: string): AlertSeverity {
  const a = alert.toLowerCase();
  if (a.includes("proteína") || a.includes("protein")) return "red";
  if (
    a.includes("glucémica") ||
    a.includes("glucemic") ||
    a.includes("glucose")
  )
    return "yellow";
  if (a.includes("consistencia") || a.includes("streak")) return "orange";
  return "blue";
}

export function getClassificationColor(
  c: Classification,
): "green" | "yellow" | "red" {
  if (c === "low") return "green";
  if (c === "medium") return "yellow";
  return "red";
}
