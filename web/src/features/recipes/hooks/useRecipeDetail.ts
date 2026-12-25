import { useCallback } from "react";
import { useQuery } from "@tanstack/react-query";

import { useToggleFavorite } from "@/features/recipes/hooks/useToggleFavorite";
import { loadRecipe } from "@/features/recipes/lib/offlineRecipes";
import type { ApiError } from "@/shared/types/http";
import type { Recipe } from "@/features/recipes/types/recipes";

export interface UseRecipeDetailResult {
  recipe: Recipe | undefined;
  isLoading: boolean;
  error: ApiError | null;
  /** Never rejects: a failed change goes back and sets `favoriteError`. */
  toggleFavorite: () => Promise<void>;
  isTogglingFavorite: boolean;
  favoriteError: ApiError | null;
}

export function useRecipeDetail(
  idInput: number | string | undefined,
): UseRecipeDetailResult {
  const id = idInput != null ? Number(idInput) : NaN;

  const detailQuery = useQuery<Recipe, ApiError>({
    queryKey: ["recipe", id],
    queryFn: () => loadRecipe(id),
    enabled: Number.isFinite(id),
    staleTime: 60 * 1000,
    networkMode: "always",
    refetchOnReconnect: "always",
  });
  const recipe = detailQuery.data;

  const { mutateAsync, isPending, error: favoriteError } = useToggleFavorite();
  const toggleFavorite = useCallback(async () => {
    if (!recipe) return;
    await mutateAsync({
      recipeId: recipe.id,
      favorited: !recipe.isFavorited,
    }).catch(() => {});
  }, [recipe, mutateAsync]);

  return {
    recipe,
    isLoading: detailQuery.isLoading,
    error: detailQuery.error ?? null,
    toggleFavorite,
    isTogglingFavorite: isPending,
    favoriteError,
  };
}
