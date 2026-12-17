import { useCallback } from "react";
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from "@tanstack/react-query";

import { recipesApi } from "@/features/recipes/api/recipesApi";
import { shoppingListApi } from "@/shared/api/shoppingListApi";
import {
  removeFavoriteFromCache,
  saveFavoriteToCache,
  saveRecipesToCache,
} from "@/shared/db/db";
import type { ApiError } from "@/shared/types/http";
import type {
  Recipe,
  RecipeFavorite,
  RecipeFilters,
  RecipeListResponse,
} from "@/features/recipes/types/recipes";
import type { ShoppingList } from "@/shared/api/shoppingListApi";

export interface UseRecipesResult {
  recipes: Recipe[];
  count: number;
  hasNextPage: boolean;
  hasPrevPage: boolean;
  glycemicNote: string | null;
  isLoading: boolean;
  isFetching: boolean;
  error: ApiError | null;
  listQuery: UseQueryResult<RecipeListResponse, ApiError>;
  addFavorite: (recipeId: number) => Promise<RecipeFavorite>;
  removeFavorite: (recipeId: number) => Promise<void>;
  isTogglingFavorite: boolean;
  shoppingList: ShoppingList | undefined;
  shoppingListError: ApiError | null;
  shoppingListQuery: UseQueryResult<ShoppingList, ApiError>;
  addFavoriteMutation: UseMutationResult<RecipeFavorite, ApiError, number>;
  removeFavoriteMutation: UseMutationResult<void, ApiError, number>;
}

export function useRecipes(filters?: RecipeFilters): UseRecipesResult {
  const queryClient = useQueryClient();
  const listKey = ["recipes", filters ?? {}] as const;
  const shoppingKey = ["recipes", "shopping"] as const;

  const listQuery = useQuery<RecipeListResponse, ApiError>({
    queryKey: listKey,
    queryFn: () => recipesApi.list(filters),
    placeholderData: keepPreviousData,
    staleTime: 30 * 1000,
  });

  if (listQuery.data?.results.length) {
    void saveRecipesToCache(listQuery.data.results).catch(() => {});
  }

  const addFavoriteMutation = useMutation<RecipeFavorite, ApiError, number>({
    mutationFn: (recipeId) => recipesApi.addFavorite(recipeId),
    onSuccess: (fav) => {
      void saveFavoriteToCache(fav).catch(() => {});
      queryClient.invalidateQueries({ queryKey: ["recipes"] });
    },
  });

  const removeFavoriteMutation = useMutation<void, ApiError, number>({
    mutationFn: (recipeId) => recipesApi.removeFavorite(recipeId),
    onSuccess: (_v, recipeId) => {
      void removeFavoriteFromCache(recipeId).catch(() => {});
      queryClient.invalidateQueries({ queryKey: ["recipes"] });
    },
  });

  const addFavorite = useCallback(
    (id: number) => addFavoriteMutation.mutateAsync(id),
    [addFavoriteMutation],
  );
  const removeFavorite = useCallback(
    (id: number) => removeFavoriteMutation.mutateAsync(id),
    [removeFavoriteMutation],
  );

  const shoppingListQuery = useQuery<ShoppingList, ApiError>({
    queryKey: shoppingKey,
    queryFn: () => shoppingListApi.getShoppingList(),
    staleTime: 60 * 1000,
  });

  return {
    recipes: listQuery.data?.results ?? [],
    count: listQuery.data?.count ?? 0,
    hasNextPage: Boolean(listQuery.data?.next),
    hasPrevPage: Boolean(listQuery.data?.previous),
    glycemicNote: listQuery.data?.glycemicNote ?? null,
    isLoading: listQuery.isLoading,
    isFetching: listQuery.isFetching,
    error: listQuery.error ?? null,
    listQuery,
    addFavorite,
    removeFavorite,
    isTogglingFavorite:
      addFavoriteMutation.isPending || removeFavoriteMutation.isPending,
    shoppingList: shoppingListQuery.data,
    shoppingListError: shoppingListQuery.error ?? null,
    shoppingListQuery,
    addFavoriteMutation,
    removeFavoriteMutation,
  };
}
