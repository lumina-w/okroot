import { describe, expect, it, beforeEach } from "vitest";
import { renderHook, waitFor, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { http, HttpResponse } from "msw";
import type { PropsWithChildren } from "react";

import { useRecipes } from "@/features/recipes/hooks/useRecipes";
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

describe("useRecipes", () => {
  beforeEach(() => {
    localStorage.clear();
    useAuthStore.getState().clearAuth();
    useAuthStore.getState().setSession({
      access: "access.tok",
      refresh: "refresh.tok",
      user: mapUserProfileToUser(fakeProfile),
    });
  });

  it("loads recipes + glycemicNote + pagination flags", async () => {
    const { result } = renderHook(() => useRecipes({ page: 1 }), {
      wrapper: wrapper(),
    });

    await waitFor(() => {
      expect(result.current.recipes).toHaveLength(1);
    });
    expect(result.current.count).toBe(1);
    expect(result.current.hasNextPage).toBe(true);
    expect(result.current.hasPrevPage).toBe(false);
    expect(result.current.glycemicNote).toBe(
      "Atención: receta moderada en azúcar",
    );
  });

  it("addFavorite mutation sends POST and invalidates", async () => {
    let calls = 0;
    server.use(
      http.post(`${API_BASE_URL}/recipes/7/favorite/`, () => {
        calls++;
        return HttpResponse.json(
          {
            data: {
              id: 70,
              recipe: 7,
              idempotency_key: null,
              synced_at: null,
            },
          },
          { status: 201 },
        );
      }),
    );

    const { result } = renderHook(() => useRecipes(), { wrapper: wrapper() });
    await waitFor(() =>
      expect(result.current.recipes.length).toBeGreaterThan(0),
    );

    await act(async () => {
      await result.current.addFavorite(7);
    });
    expect(calls).toBe(1);
  });

  it("removeFavorite mutation calls DELETE", async () => {
    let calls = 0;
    server.use(
      http.delete(`${API_BASE_URL}/recipes/:id/favorite/`, () => {
        calls += 1;
        return new HttpResponse(null, { status: 204 });
      }),
    );

    const { result } = renderHook(() => useRecipes(), { wrapper: wrapper() });
    await waitFor(() =>
      expect(result.current.recipes.length).toBeGreaterThan(0),
    );

    await act(async () => {
      await result.current.removeFavorite(1);
    });
    expect(calls).toBe(1);
  });

  it("shopping list loads via separate query", async () => {
    const { result } = renderHook(() => useRecipes(), { wrapper: wrapper() });
    await waitFor(() => {
      expect(
        result.current.shoppingList?.ingredients.length ?? 0,
      ).toBeGreaterThan(0);
    });
    expect(result.current.shoppingList?.recipesIncluded).toHaveLength(2);
  });

  it("surfaces 401 as error", async () => {
    server.use(
      http.get(`${API_BASE_URL}/recipes/`, () =>
        HttpResponse.json({ detail: "Unauthenticated" }, { status: 401 }),
      ),
    );
    useAuthStore.getState().clearAuth();
    useAuthStore.getState().setSession({
      access: "access.tok",
      refresh: "refresh.tok",
      user: mapUserProfileToUser(fakeProfile),
    });
    const { result } = renderHook(() => useRecipes(), { wrapper: wrapper() });
    await waitFor(() => {
      expect(result.current.error?.status).toBe(401);
    });
  });
});
