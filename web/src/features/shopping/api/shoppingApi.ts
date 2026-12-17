import { request, apiRoutes } from "@/shared/api";
import type { ShoppingItemBackend } from "@/features/shopping/types/shopping";

export const shoppingApi = {
  /** GET /recipes/shopping-list/items/ → raw server items (envelope-tolerant). */
  async listItems(): Promise<ShoppingItemBackend[]> {
    const res = await request<unknown>(apiRoutes.recipes.shoppingItems, {
      method: "GET",
    });
    // Accept { data: { items } }, { items }, or a raw array.
    const container =
      res && typeof res === "object" && "data" in res
        ? (res as { data: unknown }).data
        : res;
    const items =
      container && typeof container === "object" && "items" in container
        ? (container as { items: ShoppingItemBackend[] }).items
        : (container as ShoppingItemBackend[]);
    return Array.isArray(items) ? items : [];
  },
};
