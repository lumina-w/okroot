import { useCallback } from "react";
import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from "@tanstack/react-query";

import { recipesApi } from "@/features/recipes/api/recipesApi";
import {
  removeFavoriteFromCache,
  saveFavoriteToCache,
  saveRecipeToCache,
} from "@/shared/db/db";
import type { ApiError } from "@/shared/types/http";
import type { Recipe, RecipeFavorite } from "@/features/recipes/types/recipes";

export interface UseRecipeDetailResult {
  recipe: Recipe | undefined;
  isLoading: boolean;
  error: ApiError | null;
  toggleFavorite: () => Promise<void>;
  isTogglingFavorite: boolean;
  detailQuery: UseQueryResult<Recipe, ApiError>;
  addFavoriteMutation: UseMutationResult<RecipeFavorite, ApiError, void>;
  removeFavoriteMutation: UseMutationResult<void, ApiError, void>;
}

export function useRecipeDetail(
  idInput: number | string | undefined,
): UseRecipeDetailResult {
  const id = idInput != null ? Number(idInput) : NaN;
  const queryClient = useQueryClient();
  const key = ["recipe", id] as const;

  const detailQuery = useQuery<Recipe, ApiError>({
    queryKey: key,
    queryFn: () => recipesApi.getDetail(id),
    enabled: Number.isFinite(id),
    staleTime: 60 * 1000,
  });

  if (detailQuery.data) {
    void saveRecipeToCache(detailQuery.data).catch(() => {});
  }

  const addFavoriteMutation = useMutation<RecipeFavorite, ApiError, void>({
    mutationFn: () => recipesApi.addFavorite(id),
    onSuccess: (fav) => {
      void saveFavoriteToCache(fav).catch(() => {});
      queryClient.invalidateQueries({ queryKey: key });
      queryClient.invalidateQueries({ queryKey: ["recipes"] });
    },
  });

  const removeFavoriteMutation = useMutation<void, ApiError, void>({
    mutationFn: () => recipesApi.removeFavorite(id),
    onSuccess: () => {
      void removeFavoriteFromCache(id).catch(() => {});
      queryClient.invalidateQueries({ queryKey: key });
      queryClient.invalidateQueries({ queryKey: ["recipes"] });
    },
  });

  const toggleFavorite = useCallback(async () => {
    if (!detailQuery.data) return;
    if (detailQuery.data.isFavorited) {
      await removeFavoriteMutation.mutateAsync();
    } else {
      await addFavoriteMutation.mutateAsync();
    }
  }, [detailQuery.data, addFavoriteMutation, removeFavoriteMutation]);

  return {
    recipe: detailQuery.data,
    isLoading: detailQuery.isLoading,
    error: detailQuery.error ?? null,
    toggleFavorite,
    isTogglingFavorite:
      addFavoriteMutation.isPending || removeFavoriteMutation.isPending,
    detailQuery,
    addFavoriteMutation,
    removeFavoriteMutation,
  };
}
