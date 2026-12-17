import { useQuery, type UseQueryResult } from "@tanstack/react-query";

import { insightsApi } from "@/features/insights/api/insightsApi";
import type { ApiError } from "@/shared/types/http";
import type { FavoritesShoppingList } from "@/features/insights/types/insights";

export interface UseFavoritesShoppingListResult {
  list: FavoritesShoppingList | undefined;
  isLoading: boolean;
  isError: boolean;
  error: ApiError | null;
  query: UseQueryResult<FavoritesShoppingList, ApiError>;
}

/**
 * Shopping list derived from favorited recipes (GET /insights/shopping-list/).
 * Independent of the weekAnchor-scoped queries in useInsights — no date
 * filter, no relation to plan/subscription.
 */
export function useFavoritesShoppingList(): UseFavoritesShoppingListResult {
  const query = useQuery<FavoritesShoppingList, ApiError>({
    queryKey: ["insights", "favorites-shopping-list"],
    queryFn: () => insightsApi.getFavoritesShoppingList(),
    staleTime: 60 * 1000,
  });

  return {
    list: query.data,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error ?? null,
    query,
  };
}
