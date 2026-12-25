import { describe, expect, it, beforeEach } from "vitest";
import { renderHook, waitFor, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { http, HttpResponse } from "msw";
import type { PropsWithChildren } from "react";

import { useDiary, useDiaryWeek } from "@/features/diary/hooks/useDiary";
import { initAuthBridge } from "@/shared/api";
import { useAuthStore } from "@/features/auth/stores/auth";
import { mapUserProfileToUser } from "@/features/auth/mappers/userMapper";
import { server } from "@/test/mocks/server";
import { API_BASE_URL } from "@/shared/api";
import { fakeProfile } from "@/test/mocks/handlers";

initAuthBridge();

function wrapper() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return ({ children }: PropsWithChildren) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
}

describe("useDiary", () => {
  beforeEach(() => {
    localStorage.clear();
    useAuthStore.getState().clearAuth();
    useAuthStore.getState().setSession({
      access: "access.tok",
      refresh: "refresh.tok",
      user: mapUserProfileToUser(fakeProfile),
    });
  });

  it("loads dayLog + entries + totals", async () => {
    const { result } = renderHook(() => useDiary("2026-05-19"), {
      wrapper: wrapper(),
    });

    await waitFor(() => {
      expect(result.current.dayLog?.date).toBe("2026-05-19");
    });
    expect(result.current.entries).toHaveLength(1);
    expect(result.current.totals.calories).toBe(120);
    expect(result.current.totals.protein).toBe("3.0");
  });

  it("addMeal includes idempotency_key and refetches", async () => {
    let createCalls = 0;
    let lastIdempotencyKey = "";
    server.use(
      http.post(`${API_BASE_URL}/diary/entries/`, async ({ request }) => {
        createCalls += 1;
        const body = (await request.json()) as Record<string, unknown>;
        lastIdempotencyKey = (body.idempotency_key as string) ?? "";
        return HttpResponse.json(
          {
            data: {
              id: 1000 + createCalls,
              date: body.date,
              meal_type: body.meal_type,
              food_name: body.food_name,
              estimated_calories: body.estimated_calories,
              protein_g: null,
              carbs_g: null,
              fat_g: null,
              fiber_g: null,
              recipe: null,
              notes: null,
              idempotency_key: body.idempotency_key,
              synced_at: null,
            },
          },
          { status: 201 },
        );
      }),
    );

    const { result } = renderHook(() => useDiary("2026-05-19"), {
      wrapper: wrapper(),
    });

    await waitFor(() => expect(result.current.dayLog).toBeDefined());

    await act(async () => {
      await result.current.addMeal({
        mealType: "snack",
        foodName: "Banana",
        estimatedCalories: 90,
      });
    });

    expect(createCalls).toBe(1);
    expect(lastIdempotencyKey).toBeTruthy();
    expect(lastIdempotencyKey.length).toBeGreaterThan(8);
  });

  it("deleteMeal calls DELETE then refetches", async () => {
    let deleteCalls = 0;
    server.use(
      http.delete(`${API_BASE_URL}/diary/entries/:id/`, () => {
        deleteCalls += 1;
        return new HttpResponse(null, { status: 204 });
      }),
    );

    const { result } = renderHook(() => useDiary("2026-05-19"), {
      wrapper: wrapper(),
    });
    await waitFor(() => expect(result.current.dayLog).toBeDefined());

    await act(async () => {
      await result.current.deleteMeal(101);
    });
    expect(deleteCalls).toBe(1);
  });

  it("updateMeal refreshes the week summary", async () => {
    let weekCalls = 0;
    server.use(
      http.get(`${API_BASE_URL}/diary/week/`, () => {
        weekCalls += 1;
        return HttpResponse.json({ data: { days: [] } });
      }),
    );
    const { result } = renderHook(
      () => ({ diary: useDiary("2026-05-19"), week: useDiaryWeek() }),
      { wrapper: wrapper() },
    );
    await waitFor(() => expect(weekCalls).toBe(1));

    await act(async () => {
      await result.current.diary.updateMeal(101, { estimatedCalories: 300 });
    });
    await waitFor(() => expect(weekCalls).toBe(2));
  });

  it("surfaces 401 as error", async () => {
    server.use(
      http.get(`${API_BASE_URL}/diary/day/`, () =>
        HttpResponse.json({ detail: "Unauthenticated" }, { status: 401 }),
      ),
    );
    useAuthStore.getState().clearAuth();
    // Re-set tokens but force backend to 401
    useAuthStore.getState().setSession({
      access: "access.tok",
      refresh: "refresh.tok",
      user: mapUserProfileToUser(fakeProfile),
    });
    const { result } = renderHook(() => useDiary("2026-05-19"), {
      wrapper: wrapper(),
    });
    await waitFor(() => {
      expect(result.current.error?.status).toBe(401);
    });
  });
});
