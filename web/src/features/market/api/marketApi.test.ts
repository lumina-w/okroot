import { describe, it, expect, beforeEach } from "vitest";
import { configureApiAuth, isApiError, API_BASE_URL } from "@/shared/api";
import { marketApi } from "@/features/market/api/marketApi";
import { server } from "@/test/mocks/server";
import { http, HttpResponse } from "msw";

describe("marketApi", () => {
  beforeEach(() => {
    configureApiAuth({
      getAccessToken: () => "access.tok",
      refreshAccessToken: async () => null,
      onUnauthorized: () => {},
    });
    server.use();
  });

  it("getMarket returns mapped market items", async () => {
    const market = await marketApi.getMarket();
    expect(market).toBeDefined();
    expect(market.id).toBe(1);
    expect(market.items).toHaveLength(3);
    expect(market.items[0].name).toBe("Pechuga de pollo");
    expect(market.items[0].isRotative).toBe(false);
    expect(market.items[1].bought).toBe(true);
  });

  it("regenerate returns new market items", async () => {
    const market = await marketApi.regenerate(true);
    expect(market.items).toHaveLength(2);
    expect(market.items[0].name).toBe("Salmón");
  });

  it("getBaseFoods returns food list", async () => {
    const foods = await marketApi.getBaseFoods();
    expect(foods).toHaveLength(3);
    expect(foods[0].name).toBe("Pechuga de pollo");
  });

  it("addItem returns the new item", async () => {
    const item = await marketApi.addItem({
      name: "Tomates",
      quantity: 2,
      unit: "kg",
    });
    expect(item.id).toBe(10);
    expect(item.name).toBe("Tomates");
    expect(item.bought).toBe(false);
  });

  it("updateItem returns the patched item", async () => {
    const item = await marketApi.updateItem(1, { bought: true });
    expect(item.id).toBe(1);
    expect(item.bought).toBe(true);
  });

  it("deleteItem succeeds", async () => {
    await expect(marketApi.deleteItem(1)).resolves.toBeNull();
  });

  it("deleteItem 666 returns 403", async () => {
    try {
      await marketApi.deleteItem(666);
      throw new Error("expected reject");
    } catch (err) {
      expect(isApiError(err)).toBe(true);
      if (isApiError(err)) {
        expect(err.status).toBe(403);
      }
    }
  });

  it("getMarket without auth throws", async () => {
    server.use(
      http.get(`${API_BASE_URL}/market/`, () =>
        HttpResponse.json({ detail: "Unauthenticated" }, { status: 401 }),
      ),
    );
    try {
      await marketApi.getMarket();
      throw new Error("expected reject");
    } catch (err) {
      expect(isApiError(err)).toBe(true);
      if (isApiError(err)) {
        expect(err.status).toBe(401);
      }
    }
  });
});
