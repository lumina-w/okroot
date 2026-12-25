export type MealType = "breakfast" | "lunch" | "dinner" | "snack";
export type SkinStatus = "clear" | "mild" | "moderate" | "severe";
export type EnergyLevel = 1 | 2 | 3 | 4 | 5;

/* ── Backend payloads (snake_case) ──────────────────────────── */

export interface MealEntryBackend {
  id: number;
  date: string;
  meal_type: MealType;
  food_name: string;
  quantity?: number | null;
  unit?: string | null;
  estimated_calories?: number | null;
  protein_g?: string | null;
  carbs_g?: string | null;
  fat_g?: string | null;
  fiber_g?: string | null;
  recipe?: number | null;
  notes?: string | null;
  idempotency_key?: string | null;
  synced_at?: string | null;
}

export interface DayLogBackend {
  id?: number;
  date: string;
  entries: MealEntryBackend[];
  total_calories: number;
  total_protein: string;
  total_carbs: string;
  total_fat: string;
  total_fiber: string;
}

export interface DailyHealthLogBackend {
  id: number;
  date: string;
  skin_status?: SkinStatus | null;
  /** DRF serializes decimals as strings, e.g. "95.0". */
  glucose_mg_dl?: string | number | null;
  energy_level?: EnergyLevel | null;
  notes?: string | null;
  created_at: string;
  updated_at: string;
}

export interface WeekSummaryBackend {
  days: {
    date: string;
    total_calories: number;
    total_protein: string;
    total_carbs: string;
    total_fat: string;
    total_fiber: string;
    entries_count: number;
  }[];
}

export interface HealthWeekBackend {
  days: DailyHealthLogBackend[];
  avg_glucose?: number | null;
}

/* ── Frontend models (camelCase) ────────────────────────────── */

export interface MealEntry {
  id: number;
  date: string;
  mealType: MealType;
  foodName: string;
  quantity?: number | null;
  unit?: string | null;
  estimatedCalories?: number | null;
  proteinG?: string | null;
  carbsG?: string | null;
  fatG?: string | null;
  fiberG?: string | null;
  recipe?: number | null;
  notes?: string | null;
  idempotencyKey?: string | null;
  syncedAt?: string | null;
}

export interface DayLog {
  id?: number;
  date: string;
  entries: MealEntry[];
  totalCalories: number;
  totalProtein: string;
  totalCarbs: string;
  totalFat: string;
  totalFiber: string;
  /**
   * Set when the server could not be reached and this day was never downloaded
   * whole: meals saved elsewhere may be missing.
   */
  incomplete?: boolean;
}

export interface DailyHealthLog {
  id: number;
  date: string;
  skinStatus?: SkinStatus | null;
  glucoseMgDl?: number | null;
  energyLevel?: EnergyLevel | null;
  notes?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface WeekDaySummary {
  date: string;
  totalCalories: number;
  totalProtein: string;
  totalCarbs: string;
  totalFat: string;
  totalFiber: string;
  entriesCount: number;
}

export interface WeekSummary {
  days: WeekDaySummary[];
}

export interface HealthWeek {
  days: DailyHealthLog[];
  avgGlucose?: number | null;
}

/* ── Create / update payloads (camelCase optional) ──────────── */

export interface CreateMealEntryPayload {
  mealType: MealType;
  foodName: string;
  quantity?: number;
  unit?: string;
  date?: string;
  estimatedCalories?: number;
  proteinG?: string;
  carbsG?: string;
  fatG?: string;
  fiberG?: string;
  recipe?: number;
  notes?: string;
}

export interface UpdateMealEntryPayload {
  /** An omitted field is kept as is; null clears it. */
  mealType?: MealType;
  foodName?: string;
  quantity?: number;
  unit?: string;
  date?: string;
  estimatedCalories?: number | null;
  proteinG?: string | null;
  carbsG?: string | null;
  fatG?: string | null;
  fiberG?: string;
  recipe?: number;
  notes?: string;
}

export interface SaveHealthLogPayload {
  date?: string;
  /** An omitted field is kept as is; null (or "" for notes) clears it. */
  skinStatus?: SkinStatus | null;
  glucoseMgDl?: number | null;
  energyLevel?: EnergyLevel | null;
  notes?: string;
}
