import { request, apiRoutes, unwrapData } from "@/shared/api";
import { mapRecipe } from "@/features/recipes/mappers/recipeMapper";
import type {
  Recipe,
  RecipeBackend,
  RecipeFavorite,
  RecipeFavoriteBackend,
  RecipeFilters,
  RecipeListResponse,
} from "@/features/recipes/types/recipes";

export const recipesApi = {
  list(filters?: RecipeFilters): Promise<RecipeListResponse> {
    const params = new URLSearchParams();
    if (filters?.page) params.set("page", String(filters.page));
    if (filters?.mealType) params.set("meal_type", filters.mealType);
    if (filters?.minProtein != null)
      params.set("min_protein", String(filters.minProtein));
    if (filters?.maxPrep != null)
      params.set("max_prep", String(filters.maxPrep));
    if (filters?.difficulty) params.set("difficulty", filters.difficulty);
    if (filters?.bajoIg) params.set("bajo_ig", "true");
    if (filters?.favoritesOnly) params.set("favorites", "true");
    if (filters?.localOnly) params.set("local_only", "true");
    const qs = params.toString();
    return request<{
      count: number;
      next: string | null;
      previous: string | null;
      results: RecipeBackend[];
      glycemic_note?: string | null;
    }>(`${apiRoutes.recipes.list}${qs ? `?${qs}` : ""}`).then((r) => ({
      count: r.count,
      next: r.next,
      previous: r.previous,
      results: r.results.map(mapRecipe),
      glycemicNote: r.glycemic_note ?? null,
    }));
  },

  recommend(): Promise<Recipe[]> {
    return request<{ data: RecipeBackend[] } | RecipeBackend[]>(
      apiRoutes.recipes.recommend,
    ).then((r) => {
      const arr = Array.isArray(r) ? r : (r as { data: RecipeBackend[] }).data;
      return Array.isArray(arr) ? arr.map(mapRecipe) : [];
    });
  },

  getDetail(id: number): Promise<Recipe> {
    return request<unknown>(apiRoutes.recipes.detail(id)).then((r) =>
      mapRecipe(unwrapData<RecipeBackend>(r)),
    );
  },

  addFavorite(recipeId: number): Promise<RecipeFavorite> {
    return request<{ data: RecipeFavoriteBackend }>(
      apiRoutes.recipes.favorite(recipeId),
      { method: "POST" },
    ).then((r) => ({
      id: r.data.id,
      recipe: r.data.recipe,
      idempotencyKey: r.data.idempotency_key ?? null,
      syncedAt: r.data.synced_at ?? null,
    }));
  },

  removeFavorite(recipeId: number): Promise<void> {
    return request<void>(apiRoutes.recipes.favorite(recipeId), {
      method: "DELETE",
    });
  },
};
