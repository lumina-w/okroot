import { describe, expect, it, beforeEach } from "vitest";
import { http, HttpResponse } from "msw";

import { configureApiAuth, isApiError, API_BASE_URL } from "@/shared/api";
import { diaryApi } from "@/features/diary/api/diaryApi";
import { server } from "@/test/mocks/server";

describe("diaryApi", () => {
  beforeEach(() => {
    configureApiAuth({
      getAccessToken: () => "access.tok",
      refreshAccessToken: async () => null,
      onUnauthorized: () => {},
    });
  });

  it("getDayLog returns mapped DayLog", async () => {
    const log = await diaryApi.getDayLog("2026-05-19");
    expect(log.date).toBe("2026-05-19");
    expect(log.totalCalories).toBe(120);
    expect(log.entries).toHaveLength(1);
    expect(log.entries[0].mealType).toBe("breakfast");
    expect(log.entries[0].foodName).toBe("Galletas");
    expect(log.entries[0].proteinG).toBe("3.0");
  });

  it("getDayLog 401 when no token", async () => {
    configureApiAuth({
      getAccessToken: () => null,
      refreshAccessToken: async () => null,
      onUnauthorized: () => {},
    });
    try {
      await diaryApi.getDayLog("2026-05-19");
      throw new Error("expected reject");
    } catch (err) {
      expect(isApiError(err)).toBe(true);
      if (isApiError(err)) expect(err.status).toBe(401);
    }
  });

  it("createMealEntry posts snake_case body with idempotency_key", async () => {
    let received: Record<string, unknown> | null = null;
    server.use(
      http.post(`${API_BASE_URL}/diary/entries/`, async ({ request }) => {
        received = (await request.json()) as Record<string, unknown>;
        return HttpResponse.json(
          {
            data: {
              id: 42,
              date: received.date,
              meal_type: received.meal_type,
              food_name: received.food_name,
              estimated_calories: received.estimated_calories,
              protein_g: received.protein_g,
              carbs_g: received.carbs_g,
              fat_g: received.fat_g,
              fiber_g: null,
              recipe: null,
              notes: null,
              idempotency_key: received.idempotency_key,
              synced_at: null,
            },
          },
          { status: 201 },
        );
      }),
    );

    const entry = await diaryApi.createMealEntry(
      {
        mealType: "lunch",
        foodName: "Pollo y arroz",
        date: "2026-05-19",
        estimatedCalories: 500,
        proteinG: "40.0",
        carbsG: "60.0",
        fatG: "10.0",
      },
      "idem-1",
    );
    expect(received).toMatchObject({
      meal_type: "lunch",
      food_name: "Pollo y arroz",
      date: "2026-05-19",
      estimated_calories: 500,
      protein_g: "40.0",
      carbs_g: "60.0",
      fat_g: "10.0",
      idempotency_key: "idem-1",
    });
    expect(entry.id).toBe(42);
    expect(entry.mealType).toBe("lunch");
  });

  it("createMealEntry 400 surfaces field errors", async () => {
    try {
      await diaryApi.createMealEntry({ mealType: "" as never, foodName: "" });
      throw new Error("expected reject");
    } catch (err) {
      expect(isApiError(err)).toBe(true);
      if (isApiError(err)) {
        expect(err.status).toBe(400);
        expect(err.message).toBe("meal_type and food_name required");
      }
    }
  });

  it("updateMealEntry PATCHes and returns mapped entry", async () => {
    const entry = await diaryApi.updateMealEntry(123, { foodName: "Editado" });
    expect(entry.id).toBe(123);
    expect(entry.foodName).toBe("Editado");
  });

  it("deleteMealEntry resolves on 204", async () => {
    await expect(diaryApi.deleteMealEntry(42)).resolves.toBeNull();
  });

  it("deleteMealEntry 403 for foreign PK", async () => {
    try {
      await diaryApi.deleteMealEntry(666);
      throw new Error("expected reject");
    } catch (err) {
      expect(isApiError(err)).toBe(true);
      if (isApiError(err)) expect(err.status).toBe(403);
    }
  });

  it("getWeekSummary returns mapped days", async () => {
    const week = await diaryApi.getWeekSummary();
    expect(week.days).toHaveLength(1);
    expect(week.days[0].entriesCount).toBe(3);
    expect(week.days[0].totalCalories).toBe(1200);
  });

  it("getHealthLog returns mapped log", async () => {
    const log = await diaryApi.getHealthLog("2026-05-19");
    expect(log).not.toBeNull();
    expect(log?.skinStatus).toBe("clear");
    expect(log?.energyLevel).toBe(4);
    expect(log?.glucoseMgDl).toBe("95.0");
  });

  it("getHealthLog returns null on 404", async () => {
    server.use(
      http.get(`${API_BASE_URL}/diary/health/`, () =>
        HttpResponse.json({ detail: "Not found" }, { status: 404 }),
      ),
    );
    const log = await diaryApi.getHealthLog("2099-01-01");
    expect(log).toBeNull();
  });

  it("saveHealthLog POSTs payload + returns mapped log", async () => {
    let received: Record<string, unknown> | null = null;
    server.use(
      http.post(`${API_BASE_URL}/diary/health/`, async ({ request }) => {
        received = (await request.json()) as Record<string, unknown>;
        return HttpResponse.json(
          {
            data: {
              id: 5,
              date: "2026-05-19",
              skin_status: received.skin_status,
              glucose_mg_dl: received.glucose_mg_dl,
              energy_level: received.energy_level,
              notes: received.notes,
              created_at: "2026-05-19T00:00:00Z",
              updated_at: "2026-05-19T12:00:00Z",
            },
          },
          { status: 201 },
        );
      }),
    );
    const log = await diaryApi.saveHealthLog({
      date: "2026-05-19",
      skinStatus: "mild",
      glucoseMgDl: 110,
      energyLevel: 3,
      notes: "Día normal",
    });
    expect(received).toEqual({
      date: "2026-05-19",
      skin_status: "mild",
      glucose_mg_dl: 110,
      energy_level: 3,
      notes: "Día normal",
    });
    expect(log.skinStatus).toBe("mild");
    expect(log.glucoseMgDl).toBe(110);
  });

  it("getHealthWeek returns mapped days + avgGlucose", async () => {
    const week = await diaryApi.getHealthWeek();
    expect(week.days).toHaveLength(1);
    expect(week.days[0].skinStatus).toBe("clear");
    expect(week.avgGlucose).toBe(95);
  });
});
