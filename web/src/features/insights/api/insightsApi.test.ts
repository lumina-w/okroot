import { describe, expect, it, beforeEach } from "vitest";
import { http, HttpResponse } from "msw";

import { configureApiAuth, isApiError, API_BASE_URL } from "@/shared/api";
import { insightsApi } from "@/features/insights/api/insightsApi";
import { server } from "@/test/mocks/server";

describe("insightsApi", () => {
  beforeEach(() => {
    configureApiAuth({
      getAccessToken: () => "access.tok",
      refreshAccessToken: async () => null,
      onUnauthorized: () => {},
    });
  });

  it("getWeekly unwraps and maps the backend response envelope", async () => {
    const w = await insightsApi.getWeekly();
    expect(w.dateFrom).toBe("2026-05-13");
    expect(w.dateTo).toBe("2026-05-19");
    expect(w.days).toHaveLength(7);
    expect(w.days[0].totalCalories).toBe(1700);
    expect(w.avgProtein).toBeCloseTo(85.7);
    expect(w.alerts).toHaveLength(2);
    expect(w.skinAlert?.daysCount).toBe(2);
    expect(w.skinAlert?.topFoods).toEqual(["Pan", "Galletas"]);
    expect(w.avgGlucose).toBe(99);
  });

  it("getStreak returns mapped streak", async () => {
    const s = await insightsApi.getStreak();
    expect(s.currentStreak).toBe(7);
    expect(s.longestStreak).toBe(14);
    expect(s.lastLogged).toBe("2026-05-19");
  });

  it("getStreak handles null last_logged", async () => {
    server.use(
      http.get(`${API_BASE_URL}/insights/streak/`, () =>
        HttpResponse.json({
          current_streak: 0,
          longest_streak: 0,
          last_logged: null,
        }),
      ),
    );
    const s = await insightsApi.getStreak();
    expect(s.lastLogged).toBeNull();
    expect(s.currentStreak).toBe(0);
  });

  it("getGlycemic returns mapped summary", async () => {
    const g = await insightsApi.getGlycemic();
    expect(g.days).toHaveLength(7);
    expect(g.weeklyAvgGl).toBeCloseTo(17.1);
    expect(g.weeklyClassification).toBe("medium");
    expect(g.alert).toBe("Dos días con carga alta esta semana");
  });

  it("getGlycemic coalesces null GL values from an empty week", async () => {
    server.use(
      http.get(`${API_BASE_URL}/insights/glycemic/`, () =>
        HttpResponse.json({
          days: [
            {
              date: "2026-05-13",
              estimated_gl: null,
              classification: "low",
              total_carbs_g: null,
              has_recipe_data: false,
            },
          ],
          weekly_avg_gl: null,
          weekly_classification: "low",
          alert: null,
        }),
      ),
    );
    const g = await insightsApi.getGlycemic();
    // Domain type is number — nulls must become 0 so the UI never .toFixed()s null.
    expect(g.weeklyAvgGl).toBe(0);
    expect(g.days[0].estimatedGl).toBe(0);
    expect(g.days[0].totalCarbsG).toBe(0);
    expect(() => g.weeklyAvgGl.toFixed(1)).not.toThrow();
  });

  it("getGlycemic 403 surfaces error", async () => {
    server.use(
      http.get(`${API_BASE_URL}/insights/glycemic/`, () =>
        HttpResponse.json({ detail: "No tenés acceso" }, { status: 403 }),
      ),
    );
    try {
      await insightsApi.getGlycemic();
      throw new Error("expected reject");
    } catch (err) {
      expect(isApiError(err)).toBe(true);
      if (isApiError(err)) expect(err.status).toBe(403);
    }
  });

  it("getWaterLog returns mapped water", async () => {
    const w = await insightsApi.getWaterLog();
    expect(w.glasses).toBe(4);
    expect(w.percentage).toBe(50);
    expect(w.goalReached).toBe(false);
  });

  it("updateWaterLog PATCHes glasses + updates percentage", async () => {
    let receivedBody: { glasses?: number } | null = null;
    server.use(
      http.patch(`${API_BASE_URL}/insights/water/`, async ({ request }) => {
        receivedBody = (await request.json()) as { glasses?: number };
        return HttpResponse.json({
          id: 1,
          date: "2026-05-19",
          glasses: receivedBody.glasses ?? 0,
          goal_reached: (receivedBody.glasses ?? 0) >= 8,
          percentage: Math.round(((receivedBody.glasses ?? 0) / 8) * 100),
        });
      }),
    );
    const out = await insightsApi.updateWaterLog(6);
    expect(receivedBody).toEqual({ glasses: 6 });
    expect(out.glasses).toBe(6);
    expect(out.percentage).toBe(75);
    expect(out.goalReached).toBe(false);
  });

  it("getFavoritesShoppingList returns mapped ingredients + recipes", async () => {
    const list = await insightsApi.getFavoritesShoppingList();
    expect(list.ingredients).toEqual([
      "80g avena",
      "1 taza leche",
      "200g lentejas",
    ]);
    expect(list.recipesIncluded).toEqual([
      { id: 1, name: "Avena nocturna" },
      { id: 2, name: "Ensalada de lentejas" },
    ]);
  });

  it("getFavoritesShoppingList handles an empty list (no favorited recipes)", async () => {
    server.use(
      http.get(`${API_BASE_URL}/insights/shopping-list/`, () =>
        HttpResponse.json({ recipes_included: [], ingredients: [] }),
      ),
    );
    const list = await insightsApi.getFavoritesShoppingList();
    expect(list.ingredients).toEqual([]);
    expect(list.recipesIncluded).toEqual([]);
  });

  it("updateWaterLog clamps to [0, 8]", async () => {
    let received: { glasses?: number } | null = null;
    server.use(
      http.patch(`${API_BASE_URL}/insights/water/`, async ({ request }) => {
        received = (await request.json()) as { glasses?: number };
        return HttpResponse.json({
          id: 1,
          date: "2026-05-19",
          glasses: received.glasses ?? 0,
          goal_reached: false,
          percentage: 100,
        });
      }),
    );
    await insightsApi.updateWaterLog(99);
    expect(received).toEqual({ glasses: 8 });
    await insightsApi.updateWaterLog(-5);
    expect(received).toEqual({ glasses: 0 });
  });
});
