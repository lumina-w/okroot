import type { MealType } from "@/shared/types";

export type RecipeDifficulty = "easy" | "medium";

/* ── Backend shapes (snake_case) ────────────────────────────── */

export interface RecipeBackend {
  id: number;
  name: string;
  description: string;
  meal_type: MealType;
  prep_time_min: number;
  difficulty: RecipeDifficulty;
  calories: number;
  protein_g: string;
  carbs_g: string;
  fat_g: string;
  fiber_g: string;
  is_sin_tacc: boolean;
  is_sin_lactosa: boolean;
  is_sin_azucar: boolean;
  is_bajo_ig: boolean;
  ingredients: string[];
  steps: string[];
  image_url?: string | null;
  requires_specialty_ingredients: boolean;
  is_favorited: boolean;
}

/** GET /recipes/recommend/ nests macros and has no ingredients or steps. */
export interface RecipeRecommendationBackend {
  id: number;
  name: string;
  prep_time_min: number;
  macros: { calories: number; protein_g: number };
}

export interface RecipeListBackend {
  count: number;
  next: string | null;
  previous: string | null;
  results: RecipeBackend[];
}

export interface RecipeFavoriteBackend {
  id: number;
  recipe: number;
  idempotency_key?: string | null;
  synced_at?: string | null;
}

/* ── Frontend shapes (camelCase) ────────────────────────────── */

export interface Recipe {
  id: number;
  name: string;
  description: string;
  mealType: MealType;
  prepTimeMin: number;
  difficulty: RecipeDifficulty;
  calories: number;
  proteinG: string;
  carbsG: string;
  fatG: string;
  fiberG: string;
  isSinTacc: boolean;
  isSinLactosa: boolean;
  isSinAzucar: boolean;
  isBajoIg: boolean;
  ingredients: string[];
  steps: string[];
  imageUrl?: string | null;
  requiresSpecialtyIngredients: boolean;
  isFavorited: boolean;
}

export interface RecipeRecommendation {
  id: number;
  name: string;
  prepTimeMin: number;
  calories: number;
  proteinG: number;
}

export interface RecipeListResponse {
  count: number;
  next: string | null;
  previous: string | null;
  results: Recipe[];
  glycemicNote?: string | null;
  /** Read from this device because the server did not answer. */
  fromCache?: boolean;
}

export interface RecipeFavorite {
  id: number;
  recipe: number;
  idempotencyKey?: string | null;
  syncedAt?: string | null;
}

export interface RecipeFilters {
  page?: number;
  mealType?: MealType;
  minProtein?: number;
  maxPrep?: number;
  difficulty?: RecipeDifficulty;
  bajoIg?: boolean;
  favoritesOnly?: boolean;
  localOnly?: boolean;
}
