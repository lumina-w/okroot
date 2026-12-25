import type {
  Recipe,
  RecipeBackend,
  RecipeRecommendation,
  RecipeRecommendationBackend,
} from "@/features/recipes/types/recipes";

export function mapRecipe(b: RecipeBackend): Recipe {
  return {
    id: b.id,
    name: b.name,
    description: b.description,
    mealType: b.meal_type,
    prepTimeMin: b.prep_time_min,
    difficulty: b.difficulty,
    calories: b.calories,
    proteinG: b.protein_g,
    carbsG: b.carbs_g,
    fatG: b.fat_g,
    fiberG: b.fiber_g,
    isSinTacc: b.is_sin_tacc,
    isSinLactosa: b.is_sin_lactosa,
    isSinAzucar: b.is_sin_azucar,
    isBajoIg: b.is_bajo_ig,
    ingredients: b.ingredients ?? [],
    steps: b.steps ?? [],
    imageUrl: b.image_url ?? null,
    requiresSpecialtyIngredients: b.requires_specialty_ingredients,
    isFavorited: b.is_favorited,
  };
}

export function mapRecommendation(
  b: RecipeRecommendationBackend,
): RecipeRecommendation {
  return {
    id: b.id,
    name: b.name,
    prepTimeMin: b.prep_time_min,
    calories: b.macros.calories,
    proteinG: b.macros.protein_g,
  };
}
