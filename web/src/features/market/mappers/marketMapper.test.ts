import { describe, it, expect } from "vitest";
import {
  mapMarketItem,
  mapMarket,
  mapBaseFood,
  addMarketItemToBackend,
  updateMarketItemToBackend,
} from "@/features/market/mappers/marketMapper";
import type {
  MarketItemBackend,
  MarketBackend,
  BaseFoodBackend,
  AddMarketItemPayload,
  UpdateMarketItemPayload,
} from "@/features/market/types/market";

describe("marketMapper", () => {
  describe("mapMarketItem", () => {
    it("maps backend item to frontend", () => {
      const backend: MarketItemBackend = {
        id: 1,
        name: "Pechuga de pollo",
        quantity: 1,
        unit: "kg",
        base_food: { id: 7, name: "Pechuga de pollo", category: "protein" },
        is_purchased: false,
        source: "base",
      };
      const item = mapMarketItem(backend);
      expect(item.id).toBe(1);
      expect(item.name).toBe("Pechuga de pollo");
      expect(item.quantity).toBe(1);
      expect(item.unit).toBe("kg");
      expect(item.category).toBe("protein");
      expect(item.isRotative).toBe(false);
      expect(item.rotationIndex).toBeNull();
      expect(item.bought).toBe(false);
      expect(item.source).toBe("base");
    });

    it("coalesces nulls to safe defaults", () => {
      const backend: MarketItemBackend = {
        id: 2,
        name: "Arroz",
        source: "custom",
        is_purchased: false,
      };
      const item = mapMarketItem(backend);
      expect(item.quantity).toBeNull();
      expect(item.unit).toBeNull();
      expect(item.category).toBe("other");
      expect(item.isRotative).toBe(false);
      expect(item.rotationIndex).toBeNull();
      expect(item.bought).toBe(false);
    });
  });

  describe("mapMarket", () => {
    it("maps backend market with items", () => {
      const backend: MarketBackend = {
        id: 10,
        week_start: "2026-06-04",
        generated_at: "2026-06-04T12:00:00Z",
        items: [
          { id: 1, name: "Pollo", source: "base", is_purchased: false },
          { id: 2, name: "Arroz", source: "custom", is_purchased: true },
        ],
      };
      const market = mapMarket(backend);
      expect(market.id).toBe(10);
      expect(market.date).toBe("2026-06-04");
      expect(market.items).toHaveLength(2);
      expect(market.items[0].name).toBe("Pollo");
      expect(market.items[1].bought).toBe(true);
    });

    it("handles empty items array", () => {
      const backend: MarketBackend = {
        id: 11,
        week_start: "2026-06-05",
        generated_at: "2026-06-05T12:00:00Z",
        items: [],
      };
      const market = mapMarket(backend);
      expect(market.items).toHaveLength(0);
    });
  });

  describe("mapBaseFood", () => {
    it("maps backend base food", () => {
      const backend: BaseFoodBackend = {
        id: 1,
        name: "Plátano",
        category: "fruit",
        default_unit: "unidad",
      };
      const food = mapBaseFood(backend);
      expect(food.id).toBe(1);
      expect(food.name).toBe("Plátano");
      expect(food.category).toBe("fruit");
      expect(food.defaultUnit).toBe("unidad");
    });

    it("coalesces null category", () => {
      const backend: BaseFoodBackend = { id: 2, name: "Pollo" };
      const food = mapBaseFood(backend);
      expect(food.category).toBeNull();
    });
  });

  describe("addMarketItemToBackend", () => {
    it("converts payload to backend shape", () => {
      const payload: AddMarketItemPayload = {
        name: "Tomates",
        quantity: 2,
        unit: "kg",
      };
      const result = addMarketItemToBackend(payload);
      expect(result.name).toBe("Tomates");
      expect(result.quantity).toBe(2);
      expect(result.unit).toBe("kg");
      expect(result).toEqual({ name: "Tomates", quantity: 2, unit: "kg" });
    });

    it("omits undefined optional fields", () => {
      const payload: AddMarketItemPayload = { name: "Sal" };
      const result = addMarketItemToBackend(payload);
      expect(result).toEqual({ name: "Sal" });
    });
  });

  describe("updateMarketItemToBackend", () => {
    it("converts payload to backend shape", () => {
      const payload: UpdateMarketItemPayload = { bought: true, quantity: 3 };
      const result = updateMarketItemToBackend(payload);
      expect(result.is_purchased).toBe(true);
      expect(result.quantity).toBe(3);
    });

    it("omits undefined optional fields", () => {
      const payload: UpdateMarketItemPayload = {};
      const result = updateMarketItemToBackend(payload);
      expect(result).toEqual({});
    });
  });
});
