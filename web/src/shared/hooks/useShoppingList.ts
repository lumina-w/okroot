import { useRecipes } from "@/features/recipes/hooks/useRecipes";

/**
 * Returns the aggregated shopping list from all favorited recipes.
 * Wraps the recipes feature hook so shopping doesn't import from recipes directly.
 */
export function useShoppingList() {
  const { shoppingList, shoppingListError, shoppingListQuery } = useRecipes();
  return { shoppingList, shoppingListError, shoppingListQuery };
}
