import {
  useMutation,
  useQueryClient,
  type UseMutationResult,
} from "@tanstack/react-query";

import { changeFavorite } from "@/features/recipes/lib/offlineRecipes";
import type { ApiError } from "@/shared/types/http";
import type {
  Recipe,
  RecipeListResponse,
} from "@/features/recipes/types/recipes";

export interface FavoriteChange {
  recipeId: number;
  favorited: boolean;
}

/** `["recipes", ...]` also holds the shopping list and the recommendations. */
const isRecipeList = (data: unknown): data is RecipeListResponse =>
  typeof data === "object" && data !== null && "results" in data;

/** Saves or removes a favorite at once, with or without a connection. */
export function useToggleFavorite(): UseMutationResult<
  boolean,
  ApiError,
  FavoriteChange
> {
  const queryClient = useQueryClient();

  const show = ({ recipeId, favorited }: FavoriteChange) => {
    queryClient.setQueriesData<RecipeListResponse>(
      {
        queryKey: ["recipes"],
        predicate: (q) => isRecipeList(q.state.data),
      },
      (list) =>
        list && {
          ...list,
          results: list.results.map((r) =>
            r.id === recipeId ? { ...r, isFavorited: favorited } : r,
          ),
        },
    );
    queryClient.setQueryData<Recipe>(
      ["recipe", recipeId],
      (r) => r && { ...r, isFavorited: favorited },
    );
  };

  return useMutation<boolean, ApiError, FavoriteChange>({
    mutationFn: ({ recipeId, favorited }) =>
      changeFavorite(recipeId, favorited),
    // The default mode pauses mutations offline, before they can be queued.
    networkMode: "always",
    // One at a time, so two quick taps reach the server in order.
    scope: { id: "favorites" },
    onMutate: async (change) => {
      // A refetch already on its way would bring the old value back. First
      // loads are left alone: cancelled, they would never finish.
      await queryClient.cancelQueries({
        predicate: (q) =>
          isRecipeList(q.state.data) ||
          (q.queryKey[0] === "recipe" && q.state.data !== undefined),
      });
      show(change);
    },
    onError: (_err, { recipeId, favorited }) =>
      show({ recipeId, favorited: !favorited }),
    onSuccess: (queued, { recipeId }) => {
      if (queued) return;
      void queryClient.invalidateQueries({ queryKey: ["recipe", recipeId] });
      void queryClient.invalidateQueries({ queryKey: ["recipes"] });
    },
  });
}
