import { describe, it, expect, beforeEach } from "vitest";
import { renderHook, waitFor, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { PropsWithChildren } from "react";
import { useMarket } from "@/features/market/hooks/useMarket";
import { server } from "@/test/mocks/server";
import { http, HttpResponse } from "msw";
import { API_BASE_URL, configureApiAuth } from "@/shared/api";
import { useAuthStore } from "@/features/auth/stores/auth";
import { mapUserProfileToUser } from "@/features/auth/mappers/userMapper";
import { fakeProfile } from "@/test/mocks/handlers";

function wrapper() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return ({ children }: PropsWithChildren) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
}

describe("useMarket", () => {
  beforeEach(() => {
    configureApiAuth({
      getAccessToken: () => "access.tok",
      refreshAccessToken: async () => null,
      onUnauthorized: () => {},
    });
    useAuthStore.getState().clearAuth();
    useAuthStore.getState().setSession({
      access: "access.tok",
      refresh: "refresh.tok",
      user: mapUserProfileToUser(fakeProfile),
    });
    server.use();
  });

  it("loads market data", async () => {
    const { result } = renderHook(() => useMarket(), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.market).toBeDefined();
    expect(result.current.market?.items).toHaveLength(3);
  });

  it("loads base foods", async () => {
    const { result } = renderHook(() => useMarket(), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.baseFoods).toHaveLength(3);
  });

  it("regenerate fetches new market", async () => {
    server.use(
      http.get(`${API_BASE_URL}/market/`, () =>
        HttpResponse.json({
          data: {
            id: 2,
            date: "2026-06-04",
            user: 1,
            items: [
              { id: 4, name: "Salmón", quantity: 500, unit: "g", category: "proteinas", is_rotative: false, rotation_index: null, bought: false, source: "ai" },
              { id: 5, name: "Espinacas", quantity: 1, unit: "manojo", category: "verduras", is_rotative: true, rotation_index: 1, bought: false, source: "ai" },
            ],
          },
        }),
      ),
    );
    const { result } = renderHook(() => useMarket(), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    await act(async () => {
      await result.current.regenerate();
    });
    await waitFor(() => expect(result.current.market?.items).toHaveLength(2));
  });

  it("handles error state", async () => {
    server.use(
      http.get(`${API_BASE_URL}/market/`, () =>
        HttpResponse.json({ detail: "Server error" }, { status: 500 }),
      ),
    );
    const { result } = renderHook(() => useMarket(), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.error).toBeDefined();
  });
});
