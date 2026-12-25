import { useQuery, type UseQueryResult } from "@tanstack/react-query";

import { recipesApi } from "@/features/recipes/api/recipesApi";
import type { RecipeRecommendation } from "@/features/recipes/types/recipes";
import type { ApiError } from "@/shared/types/http";

export function useRecommendedRecipes(): UseQueryResult<
  RecipeRecommendation[],
  ApiError
> {
  return useQuery<RecipeRecommendation[], ApiError>({
    queryKey: ["recipes", "recommend"],
    queryFn: () => recipesApi.recommend(),
    staleTime: 5 * 60 * 1000,
  });
}
