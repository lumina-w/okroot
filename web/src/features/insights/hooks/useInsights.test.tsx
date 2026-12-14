import { describe, expect, it, beforeEach } from "vitest";
import { renderHook, waitFor, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { http, HttpResponse } from "msw";
import type { PropsWithChildren } from "react";

import { useInsights } from "@/features/insights/hooks/useInsights";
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

function loginAs(isDiabetica: boolean): void {
  useAuthStore.getState().clearAuth();
  useAuthStore.getState().setSession({
    access: "access.tok",
    refresh: "refresh.tok",
    user: { ...mapUserProfileToUser(fakeProfile), isDiabetica },
  });
}

describe("useInsights", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("loads weekly + streak + water (non-diabetic skips glycemic)", async () => {
    loginAs(false);
    const { result } = renderHook(() => useInsights(), { wrapper: wrapper() });

    await waitFor(() => {
      expect(result.current.weekly?.daysLogged).toBe(7);
    });
    expect(result.current.streak?.currentStreak).toBe(7);
    expect(result.current.water?.glasses).toBe(4);
    expect(result.current.glycemic).toBeUndefined();
    expect(result.current.glycemicForbidden).toBe(false);
  });

  it("diabetic user loads glycemic too", async () => {
    loginAs(true);
    const { result } = renderHook(() => useInsights(), { wrapper: wrapper() });

    await waitFor(() => {
      expect(result.current.glycemic?.weeklyClassification).toBe("medium");
    });
    expect(result.current.glycemic?.days).toHaveLength(7);
  });

  it("glycemic 403 sets glycemicForbidden + does not surface as global error", async () => {
    server.use(
      http.get(`${API_BASE_URL}/insights/glycemic/`, () =>
        HttpResponse.json({ detail: "No tenés acceso" }, { status: 403 }),
      ),
    );
    loginAs(true);
    const { result } = renderHook(() => useInsights(), { wrapper: wrapper() });

    await waitFor(() => {
      expect(result.current.glycemicForbidden).toBe(true);
    });
    expect(result.current.error).toBeNull();
  });

  it("updateWater PATCHes + invalidates query", async () => {
    let serverGlasses = 4;
    server.use(
      http.get(`${API_BASE_URL}/insights/water/`, () =>
        HttpResponse.json({
          id: 1,
          date: "2026-05-19",
          glasses: serverGlasses,
          goal_reached: serverGlasses >= 8,
          percentage: Math.round((serverGlasses / 8) * 100),
        }),
      ),
      http.patch(`${API_BASE_URL}/insights/water/`, async ({ request }) => {
        const body = (await request.json()) as { glasses?: number };
        serverGlasses = Math.max(0, Math.min(8, body.glasses ?? 0));
        return HttpResponse.json({
          id: 1,
          date: "2026-05-19",
          glasses: serverGlasses,
          goal_reached: serverGlasses >= 8,
          percentage: Math.round((serverGlasses / 8) * 100),
        });
      }),
    );

    loginAs(false);
    const { result } = renderHook(() => useInsights(), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.water?.glasses).toBe(4));

    await act(async () => {
      await result.current.updateWater(6);
    });
    await waitFor(() => {
      expect(result.current.water?.glasses).toBe(6);
      expect(result.current.water?.percentage).toBe(75);
    });
  });

  it("streak with null last_logged still works", async () => {
    server.use(
      http.get(`${API_BASE_URL}/insights/streak/`, () =>
        HttpResponse.json({
          current_streak: 0,
          longest_streak: 0,
          last_logged: null,
        }),
      ),
    );
    loginAs(false);
    const { result } = renderHook(() => useInsights(), { wrapper: wrapper() });

    await waitFor(() => {
      expect(result.current.streak?.lastLogged).toBeNull();
    });
  });
});
