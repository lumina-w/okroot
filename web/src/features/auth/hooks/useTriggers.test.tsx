import { describe, expect, it, beforeEach } from "vitest";
import { renderHook, waitFor, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { http, HttpResponse } from "msw";
import type { PropsWithChildren } from "react";

import { useTriggers } from "@/features/auth/hooks/useTriggers";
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

describe("useTriggers", () => {
  beforeEach(() => {
    localStorage.clear();
    useAuthStore.getState().clearAuth();
    useAuthStore.getState().setSession({
      access: "access.tok",
      refresh: "refresh.tok",
      user: mapUserProfileToUser(fakeProfile),
    });
  });

  it("list returns mapped triggers", async () => {
    const { result } = renderHook(() => useTriggers(), { wrapper: wrapper() });

    await waitFor(() => {
      expect(result.current.triggers).toHaveLength(2);
    });
    expect(result.current.triggers[0].ingredientName).toBe("Maní");
    expect(result.current.triggers[1].condition).toBe("lactose");
  });

  it("add POSTs snake_case body and surfaces mapped trigger", async () => {
    let received: Record<string, unknown> | null = null;
    server.use(
      http.post(`${API_BASE_URL}/auth/triggers/`, async ({ request }) => {
        received = (await request.json()) as Record<string, unknown>;
        return HttpResponse.json(
          {
            data: {
              id: 42,
              ingredient_name: received.ingredient_name,
              condition: received.condition,
              confirmed: false,
              notes: received.notes ?? null,
            },
          },
          { status: 201 },
        );
      }),
    );

    const { result } = renderHook(() => useTriggers(), { wrapper: wrapper() });
    await waitFor(() =>
      expect(result.current.triggers.length).toBeGreaterThan(0),
    );

    let saved: Awaited<ReturnType<typeof result.current.add>> | undefined;
    await act(async () => {
      saved = await result.current.add({
        ingredientName: "Soja",
        condition: "custom",
        notes: "leve",
      });
    });
    expect(received).toEqual({
      ingredient_name: "Soja",
      condition: "custom",
      notes: "leve",
    });
    expect(saved?.id).toBe(42);
    expect(saved?.ingredientName).toBe("Soja");
  });

  it("add 400 surfaces error", async () => {
    server.use(
      http.post(`${API_BASE_URL}/auth/triggers/`, () =>
        HttpResponse.json(
          { error: "Faltan datos", detail: { ingredient_name: ["required"] } },
          { status: 400 },
        ),
      ),
    );
    const { result } = renderHook(() => useTriggers(), { wrapper: wrapper() });
    await waitFor(() =>
      expect(result.current.triggers.length).toBeGreaterThan(0),
    );

    await act(async () => {
      await expect(
        result.current.add({ ingredientName: "", condition: "custom" }),
      ).rejects.toMatchObject({ status: 400 });
    });
  });

  it("remove calls DELETE", async () => {
    let calls = 0;
    server.use(
      http.delete(`${API_BASE_URL}/auth/triggers/:id/`, () => {
        calls += 1;
        return new HttpResponse(null, { status: 204 });
      }),
    );
    const { result } = renderHook(() => useTriggers(), { wrapper: wrapper() });
    await waitFor(() =>
      expect(result.current.triggers.length).toBeGreaterThan(0),
    );

    await act(async () => {
      await result.current.remove(1);
    });
    expect(calls).toBe(1);
  });
});
