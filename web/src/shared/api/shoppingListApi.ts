import { request, unwrapData } from "@/shared/api/client";
import { apiRoutes } from "@/shared/api/routes";

/* ── Backend shapes (snake_case) ────────────────────────────── */

export interface ShoppingListBackend {
  ingredients: string[];
  recipes_included: {
    recipe_id: number;
    recipe_name: string;
    ingredients_from_recipe: string[];
  }[];
}

export interface ShoppingListItemBackend {
  id: number;
  name: string;
  quantity?: number | string | null;
  unit?: string | null;
  category?: string | null;
  bought?: boolean;
}

/* ── Frontend shapes (camelCase) ────────────────────────────── */

export interface ShoppingList {
  ingredients: string[];
  recipesIncluded: {
    recipeId: number;
    recipeName: string;
    ingredientsFromRecipe: string[];
  }[];
}

export interface ShoppingListItem {
  id: number;
  name: string;
  quantity: number | null;
  unit: string | null;
  category: string | null;
  checked: boolean;
}

export interface AddShoppingListItemPayload {
  name: string;
  quantity: number;
  unit: string;
  category: string;
}

export interface UpdateShoppingListItemPayload {
  name?: string;
  quantity?: number | null;
  unit?: string | null;
  category?: string | null;
  checked?: boolean;
}

/* ── Mappers ─────────────────────────────────────────────────── */

export function mapShoppingList(b: ShoppingListBackend): ShoppingList {
  return {
    ingredients: b.ingredients ?? [],
    recipesIncluded: (b.recipes_included ?? []).map((r) => ({
      recipeId: r.recipe_id,
      recipeName: r.recipe_name,
      ingredientsFromRecipe: r.ingredients_from_recipe ?? [],
    })),
  };
}

export function mapShoppingListItem(
  b: ShoppingListItemBackend,
): ShoppingListItem {
  return {
    id: b.id,
    name: b.name,
    quantity: b.quantity == null ? null : Number(b.quantity),
    unit: b.unit ?? null,
    category: b.category ?? null,
    checked: b.bought ?? false,
  };
}

/* ── API ─────────────────────────────────────────────────────── */

export const shoppingListApi = {
  getShoppingList(): Promise<ShoppingList> {
    return request<unknown>(apiRoutes.recipes.shoppingList).then((r) =>
      mapShoppingList(unwrapData<ShoppingListBackend>(r)),
    );
  },

  addShoppingItem(
    payload: AddShoppingListItemPayload,
    idempotencyKey: string,
  ): Promise<ShoppingListItem> {
    return request<{ data: ShoppingListItemBackend }>(
      apiRoutes.recipes.shoppingItems,
      {
        method: "POST",
        body: { ...payload, idempotency_key: idempotencyKey },
      },
    ).then((r) => mapShoppingListItem(r.data));
  },

  updateShoppingItem(
    id: number,
    payload: UpdateShoppingListItemPayload,
  ): Promise<ShoppingListItem> {
    return request<{ data: ShoppingListItemBackend }>(
      apiRoutes.recipes.shoppingItem(id),
      {
        method: "PATCH",
        body: {
          ...payload,
          ...(payload.checked !== undefined
            ? { bought: payload.checked, checked: undefined }
            : {}),
        },
      },
    ).then((r) => mapShoppingListItem(r.data));
  },

  deleteShoppingItem(id: number): Promise<void> {
    return request<void>(apiRoutes.recipes.shoppingItem(id), {
      method: "DELETE",
    });
  },
};
