import { describe, expect, it, beforeEach } from "vitest";
import { http, HttpResponse } from "msw";

import { API_BASE_URL, configureApiAuth } from "@/shared/api";
import { server } from "@/test/mocks/server";
import { shoppingListApi } from "@/shared/api/shoppingListApi";

describe("shoppingListApi", () => {
  beforeEach(() => {
    configureApiAuth({
      getAccessToken: () => "access.tok",
      refreshAccessToken: async () => null,
      onUnauthorized: () => {},
    });
  });

  it("getShoppingList returns mapped ingredients + recipes", async () => {
    const list = await shoppingListApi.getShoppingList();
    expect(list.ingredients).toContain("80g avena");
    expect(list.recipesIncluded).toHaveLength(2);
    expect(list.recipesIncluded[0].recipeId).toBe(1);
    expect(list.recipesIncluded[0].recipeName).toBe("Avena nocturna");
  });

  it("creates an item with the backend idempotency contract", async () => {
    let posted: unknown;
    server.use(
      http.post(
        `${API_BASE_URL}/recipes/shopping-list/items/`,
        async ({ request }) => {
          posted = await request.json();
          return HttpResponse.json(
            {
              data: {
                id: 7,
                name: "Rice",
                quantity: "2.00",
                unit: "kg",
                category: "granos",
                bought: false,
              },
            },
            { status: 201 },
          );
        },
      ),
    );

    const item = await shoppingListApi.addShoppingItem(
      { name: "Rice", quantity: 2, unit: "kg", category: "granos" },
      "34fcb58b-59ee-4d09-8e7d-6ca96f5b01c7",
    );

    expect(posted).toEqual({
      name: "Rice",
      quantity: 2,
      unit: "kg",
      category: "granos",
      idempotency_key: "34fcb58b-59ee-4d09-8e7d-6ca96f5b01c7",
    });
    expect(item).toMatchObject({ quantity: 2, checked: false });
  });

  it("maps checked to bought when updating an item", async () => {
    let patched: unknown;
    server.use(
      http.patch(
        `${API_BASE_URL}/recipes/shopping-list/items/7/`,
        async ({ request }) => {
          patched = await request.json();
          return HttpResponse.json({
            data: {
              id: 7,
              name: "Rice",
              quantity: "2.00",
              unit: "kg",
              category: "granos",
              bought: true,
            },
          });
        },
      ),
    );

    const item = await shoppingListApi.updateShoppingItem(7, {
      checked: true,
    });

    expect(patched).toEqual({ bought: true });
    expect(item.checked).toBe(true);
  });
});
