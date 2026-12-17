import { describe, expect, it, beforeEach } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { http, HttpResponse } from "msw";
import type { PropsWithChildren } from "react";

import { useFavoritesShoppingList } from "@/features/insights/hooks/useFavoritesShoppingList";
import { initAuthBridge, API_BASE_URL } from "@/shared/api";
import { useAuthStore } from "@/features/auth/stores/auth";
import { mapUserProfileToUser } from "@/features/auth/mappers/userMapper";
import { server } from "@/test/mocks/server";
import { fakeProfile } from "@/test/mocks/handlers";

initAuthBridge();

function wrapper() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return ({ children }: PropsWithChildren) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
}

describe("useFavoritesShoppingList", () => {
  beforeEach(() => {
    localStorage.clear();
    useAuthStore.getState().clearAuth();
    useAuthStore.getState().setSession({
      access: "access.tok",
      refresh: "refresh.tok",
      user: mapUserProfileToUser(fakeProfile),
    });
  });

  it("loads ingredients + recipes_included", async () => {
    const { result } = renderHook(() => useFavoritesShoppingList(), {
      wrapper: wrapper(),
    });

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.list?.ingredients).toHaveLength(3);
    expect(result.current.list?.recipesIncluded).toHaveLength(2);
    expect(result.current.isError).toBe(false);
  });

  it("returns an empty list when the user has no favorited recipes", async () => {
    server.use(
      http.get(`${API_BASE_URL}/insights/shopping-list/`, () =>
        HttpResponse.json({ recipes_included: [], ingredients: [] }),
      ),
    );

    const { result } = renderHook(() => useFavoritesShoppingList(), {
      wrapper: wrapper(),
    });

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.list?.ingredients).toEqual([]);
    expect(result.current.list?.recipesIncluded).toEqual([]);
  });

  it("surfaces a load failure via isError", async () => {
    server.use(
      http.get(`${API_BASE_URL}/insights/shopping-list/`, () =>
        HttpResponse.json({ detail: "boom" }, { status: 500 }),
      ),
    );

    const { result } = renderHook(() => useFavoritesShoppingList(), {
      wrapper: wrapper(),
    });

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.list).toBeUndefined();
  });
});
