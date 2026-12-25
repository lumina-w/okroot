import {
  keepPreviousData,
  useQuery,
  useQueryClient,
  type UseQueryResult,
} from "@tanstack/react-query";

import { useToggleFavorite } from "@/features/recipes/hooks/useToggleFavorite";
import { loadRecipes } from "@/features/recipes/lib/offlineRecipes";
import { shoppingListApi } from "@/shared/api/shoppingListApi";
import type { ApiError } from "@/shared/types/http";
import type {
  Recipe,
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
  /** The list comes from this device because the server did not answer. */
  isFromCache: boolean;
  isLoading: boolean;
  isFetching: boolean;
  error: ApiError | null;
  listQuery: UseQueryResult<RecipeListResponse, ApiError>;
  /** Never rejects: a failed change goes back and sets `favoriteError`. */
  setFavorite: (recipeId: number, favorited: boolean) => Promise<void>;
  isTogglingFavorite: boolean;
  favoriteError: ApiError | null;
  clearFavoriteError: () => void;
  shoppingList: ShoppingList | undefined;
  shoppingListError: ApiError | null;
  shoppingListQuery: UseQueryResult<ShoppingList, ApiError>;
}

export function useRecipes(filters: RecipeFilters = {}): UseRecipesResult {
  const queryClient = useQueryClient();
  const listKey = ["recipes", filters] as const;

  const listQuery = useQuery<RecipeListResponse, ApiError>({
    queryKey: listKey,
    queryFn: () =>
      loadRecipes(
        filters,
        queryClient.getQueryData<RecipeListResponse>(listKey),
      ),
    placeholderData: keepPreviousData,
    staleTime: 30 * 1000,
    networkMode: "always",
    refetchOnReconnect: "always",
  });

  const favorite = useToggleFavorite();

  const shoppingListQuery = useQuery<ShoppingList, ApiError>({
    queryKey: ["recipes", "shopping"],
    queryFn: () => shoppingListApi.getShoppingList(),
    staleTime: 60 * 1000,
  });

  return {
    recipes: listQuery.data?.results ?? [],
    count: listQuery.data?.count ?? 0,
    hasNextPage: Boolean(listQuery.data?.next),
    hasPrevPage: Boolean(listQuery.data?.previous),
    glycemicNote: listQuery.data?.glycemicNote ?? null,
    isFromCache: listQuery.data?.fromCache ?? false,
    isLoading: listQuery.isLoading,
    isFetching: listQuery.isFetching,
    error: listQuery.error ?? null,
    listQuery,
    setFavorite: async (recipeId, favorited) => {
      await favorite.mutateAsync({ recipeId, favorited }).catch(() => {});
    },
    isTogglingFavorite: favorite.isPending,
    favoriteError: favorite.error,
    clearFavoriteError: favorite.reset,
    shoppingList: shoppingListQuery.data,
    shoppingListError: shoppingListQuery.error ?? null,
    shoppingListQuery,
  };
}
