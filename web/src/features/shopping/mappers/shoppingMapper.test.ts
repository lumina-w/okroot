import { describe, expect, it } from "vitest";

import { mapShoppingItem, mapShoppingItems } from "@/features/shopping/mappers/shoppingMapper";
import type { ShoppingItemBackend } from "@/features/shopping/types/shopping";

describe("mapShoppingItem", () => {
  it("maps the backend bought field to the UI checked field", () => {
    const backend: ShoppingItemBackend = {
      id: 7,
      name: "Arroz",
      quantity: 2,
      unit: "kg",
      category: "granos",
      bought: true,
    };
    expect(mapShoppingItem(backend)).toEqual({
      id: 7,
      name: "Arroz",
      quantity: 2,
      unit: "kg",
      category: "granos",
      checked: true,
      idempotencyKey: null,
    });
  });

  it("defaults nullable/missing fields", () => {
    const backend: ShoppingItemBackend = { id: 1, name: "Huevo" };
    expect(mapShoppingItem(backend)).toEqual({
      id: 1,
      name: "Huevo",
      quantity: 0,
      unit: "",
      category: "otros",
      checked: false,
      idempotencyKey: null,
    });
  });

  it("coerces a string quantity to a number", () => {
    const backend: ShoppingItemBackend = {
      id: 2,
      name: "Leche",
      quantity: "3",
    };
    expect(mapShoppingItem(backend).quantity).toBe(3);
  });
});

describe("mapShoppingItems", () => {
  it("maps a list", () => {
    const list: ShoppingItemBackend[] = [
      { id: 1, name: "A", bought: true },
      { id: 2, name: "B", bought: false },
    ];
    expect(mapShoppingItems(list).map((i) => i.checked)).toEqual([true, false]);
  });
});
