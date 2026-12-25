// OKroot — Domain types (v1.0 · Lúmina W)

/* ── Shared ─────────────────────────────────────────────── */

export interface Macros {
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
}

/* ── User ───────────────────────────────────────────────── */

export type Condition = "celiaca" | "diabetica" | "lactosa";

/** UI-side activity level (Spanish). Mapped to `ActivityLevelBackend` when posting. */
export type ActivityLevel = "sedentaria" | "leve" | "moderada" | "intensa";
/** UI-side goal (Spanish). Mapped to `FitGoalBackend` when posting. */
export type Goal = "bajar" | "musculo" | "mantener" | "mejor";

export interface User {
  id: string | number;
  email: string;
  name: string;
  avatarUrl?: string;
  /** Display labels, e.g. ['Celíaca', 'Diabética T2'] */
  conditions?: string[];
  /** Backend slugs, e.g. ['celiaca', 'diabetica'] */
  dietary_restrictions?: string[];
  tdee_override?: number | null;
  birthDate?: string | null;
  age?: number | null;
  weight?: number | null;
  height?: number | null;
  activityLevel?: ActivityLevel | string;
  goal?: Goal;
  /* camelCase backend fields (populated via mapUserProfileToUser) */
  isCeliaca?: boolean;
  isDiabetica?: boolean;
  isLactosa?: boolean;
  fitGoal?: string;
  weightKg?: number | null;
  heightCm?: number | null;
  tdeeKcal?: number | null;
  dailyCalorieTarget?: number | null;
  /** Null when the backend lacks the data to compute them. */
  macroTargets?: { proteinG: number; carbsG: number; fatG: number } | null;
  isPro?: boolean;
  preferLocalIngredients?: boolean;
  onboardingComplete?: boolean;
  /** False for Google/Apple accounts until they create a password. */
  hasPassword?: boolean;
  /** Only an explicit `false` asks the user to confirm their email. */
  isEmailVerified?: boolean;
  dateJoined?: Date;
  /** Optional: absent on a user persisted before the backend started sending it. */
  freeMonthlyScanLimit?: number;
}

/* ── Scanner ────────────────────────────────────────────── */

export type Verdict = "ok" | "caution" | "no" | "needs_complement" | "unknown";

export type RiskLevel =
  | "safe"
  | "trace_risk"
  | "contains"
  | "needs_complement"
  | "unknown";

export interface ScanResult {
  id: number;
  /** owner user id */
  user?: number;
  verdict: Verdict;
  /** free-text response from the AI */
  analysis_text: string;
  thumbnail_url?: string;
  risk_level: RiskLevel;
  cross_contamination_warning?: boolean;
  triggered_conditions?: string[];
  hidden_ingredients?: string[];
  tokens_used?: number;
  created_at: string;
  synced_at?: string;

  /* ── Legacy / display-only (optional) ──────────────────
   * Older surfaces (AddFoodSheet, mock seeds) still read these.
   * The backend does not return them; treat as opt-in.
   * ───────────────────────────────────────────────────── */
  name?: string;
  analysis?: string;
  tags?: string[];
  macros?: Macros;
  scannedAt?: string;
}

/* ── Diary ──────────────────────────────────────────────── */

/** Backend enum for `meal_type`. */
export type MealType = "breakfast" | "lunch" | "dinner" | "snack";

export const MEAL_TYPES: MealType[] = ["breakfast", "lunch", "dinner", "snack"];

export interface MealEntry {
  id: number;
  /** FK to DayLog */
  day_log?: number;
  meal_type: MealType;
  food_name: string;
  estimated_calories?: number | null;
  protein_g?: number | null;
  carbs_g?: number | null;
  fat_g?: number | null;
  fiber_g?: number | null;
  /** FK to Recipe (numeric backend id) */
  recipe?: number | null;
  notes?: string | null;
  idempotency_key?: string;
  synced_at?: string;
  created_at?: string;
}

export interface DayLog {
  id?: number;
  user?: number;
  /** YYYY-MM-DD */
  date: string;
  entries?: MealEntry[];
  total_calories?: number;
  total_protein?: number;
  total_carbs?: number;
  total_fat?: number;
  total_fiber?: number;
}

export type EnergyLevel = 1 | 2 | 3 | 4 | 5;

export interface DailyHealthLog {
  id?: number;
  user?: number;
  date: string;
  glucose_mg_dl?: number | null;
  energy_level?: EnergyLevel;
  skin_status?: string | null;
  notes?: string | null;
  created_at?: string;
}

export interface WeekSummary {
  days: (DayLog & { health_log?: DailyHealthLog })[];
  avg_calories?: number;
  avg_protein?: number;
  avg_carbs?: number;
  avg_fat?: number;
}

/* ── Diary (legacy / display-only) ─────────────────────────
 * Legacy Spanish-coded shape kept around for any surface that
 * hasn't migrated yet. Treat as opt-in.
 * ────────────────────────────────────────────────────────── */

export type MealSlot = "desayuno" | "almuerzo" | "cena" | "snack";

export const MEAL_SLOTS: MealSlot[] = ["desayuno", "almuerzo", "cena", "snack"];

export interface DiaryEntry {
  id: string;
  mealSlot: MealSlot;
  name: string;
  macros: Macros;
  loggedAt: string; // ISO 8601
}

export interface MacroGoals {
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
}

/* ── Recipes ────────────────────────────────────────────── */

export type RecipeDifficulty = "easy" | "medium";

export interface Recipe {
  id: number;
  name: string;
  description: string;
  meal_type: MealType;
  prep_time_min: number;
  difficulty: RecipeDifficulty;
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  fiber_g: number;
  is_sin_tacc: boolean;
  is_sin_lactosa: boolean;
  is_sin_azucar: boolean;
  is_bajo_ig: boolean;
  ingredients: string[];
  steps: string[];
  image_url?: string | null;
  is_published?: boolean;
  requires_specialty_ingredients?: boolean;
  created_at?: string;
  /** Optional flag if the backend annotates per-recipe favorite state. */
  is_favorite?: boolean;
}

export interface RecipeFavorite {
  id?: number;
  user?: number;
  /** FK to Recipe */
  recipe: number;
  idempotency_key?: string;
  synced_at?: string;
  created_at?: string;
}

/** Filter set sent to /api/recipes/?... */
export interface RecipeFilters {
  meal_type?: MealType;
  min_protein?: number;
  max_prep?: number;
  difficulty?: RecipeDifficulty;
  bajo_ig?: boolean;
  favorites?: boolean;
}

/* ── Insights ───────────────────────────────────────────── */

export interface WeeklySummary {
  avg_calories: number;
  avg_protein: number;
  avg_carbs: number;
  avg_fat: number;
  days_logged: number;
  alerts: string[];
  current_streak: number;
  best_streak: number;
}

export interface StreakDay {
  /** YYYY-MM-DD */
  date: string;
  logged: boolean;
}

export interface StreakData {
  current: number;
  best: number;
  history: StreakDay[];
}

export interface GlycemicData {
  avg_glucose: number;
  min: number;
  max: number;
  readings_count: number;
  /** `[low, high]` mg/dL */
  target_range: [number, number];
  in_range_percentage: number;
}

export interface WaterLog {
  glasses: number;
  goal: number;
  goal_reached: boolean;
  percentage: number;
}

/* ── Onboarding ─────────────────────────────────────────── */

export interface OnboardingData {
  conditions: Condition[];
  goal: Goal;
  age: number;
  weight: number;
  height: number;
  activityLevel: ActivityLevel;
}
