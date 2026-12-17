import { describe, expect, it, beforeEach, vi, type Mock } from "vitest";
import { renderHook, waitFor, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { http, HttpResponse } from "msw";
import type { PropsWithChildren } from "react";

const connectivity = vi.hoisted(() => ({ online: true }));

vi.mock("@/shared/connectivity/connectivity", () => ({
  connectivityManager: { isOnline: () => connectivity.online },
}));

vi.mock("@/shared/db/db", () => ({
  generateIdempotencyKey: vi.fn(() => "key-1"),
  savePendingOp: vi.fn(async () => 1),
}));

import { useShoppingItems } from "@/features/shopping/hooks/useShoppingItems";
import * as db from "@/shared/db/db";
import { initAuthBridge, API_BASE_URL } from "@/shared/api";
import { useAuthStore } from "@/features/auth/stores/auth";
import { mapUserProfileToUser } from "@/features/auth/mappers/userMapper";
import { server } from "@/test/mocks/server";
import { fakeProfile } from "@/test/mocks/handlers";

initAuthBridge();

const savePendingOp = db.savePendingOp as Mock;
const ITEMS_URL = `${API_BASE_URL}/recipes/shopping-list/items/`;

function wrapper() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return ({ children }: PropsWithChildren) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
}

function mockList(items: unknown[]) {
  server.use(http.get(ITEMS_URL, () => HttpResponse.json({ data: { items } })));
}

describe("useShoppingItems", () => {
  beforeEach(() => {
    connectivity.online = true;
    vi.clearAllMocks();
    localStorage.clear();
    useAuthStore.getState().clearAuth();
    useAuthStore.getState().setSession({
      access: "access.tok",
      refresh: "refresh.tok",
      user: mapUserProfileToUser(fakeProfile),
    });
  });

  it("loads items annotated with rotation metadata", async () => {
    mockList([
      {
        id: 1,
        name: "Arroz",
        quantity: 1,
        unit: "kg",
        category: "granos",
        bought: false,
      },
    ]);

    const { result } = renderHook(() => useShoppingItems(), {
      wrapper: wrapper(),
    });

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.items).toHaveLength(1);
    expect(result.current.items[0]).toMatchObject({
      name: "Arroz",
      checked: false,
      isRotative: false,
    });
  });

  it("addItem calls shoppingListApi POST and updates the cache on success", async () => {
    mockList([]);
    let posted: unknown = null;
    server.use(
      http.post(ITEMS_URL, async ({ request }) => {
        posted = await request.json();
        return HttpResponse.json(
          {
            data: {
              id: 9,
              name: "Huevo",
              quantity: 12,
              unit: "unidad",
              category: "proteinas",
              bought: false,
            },
          },
          { status: 201 },
        );
      }),
    );

    const { result } = renderHook(() => useShoppingItems(), {
      wrapper: wrapper(),
    });
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    await act(async () => {
      await result.current.addItem({
        name: "Huevo",
        quantity: 12,
        unit: "unidad",
        category: "proteinas",
      });
    });

    expect(posted).toMatchObject({
      name: "Huevo",
      idempotency_key: "key-1",
    });
    expect(savePendingOp).not.toHaveBeenCalled();
    await waitFor(() =>
      expect(result.current.items.some((i) => i.name === "Huevo")).toBe(true),
    );
  });

  it("toggleChecked calls shoppingListApi PATCH and flips the cached item", async () => {
    mockList([
      {
        id: 3,
        name: "Leche",
        quantity: 1,
        unit: "l",
        category: "lacteos",
        bought: false,
      },
    ]);
    let patched: unknown = null;
    server.use(
      http.patch(`${ITEMS_URL}3/`, async ({ request }) => {
        patched = await request.json();
        return HttpResponse.json({
          data: {
            id: 3,
            name: "Leche",
            quantity: 1,
            unit: "l",
            category: "lacteos",
            bought: true,
          },
        });
      }),
    );

    const { result } = renderHook(() => useShoppingItems(), {
      wrapper: wrapper(),
    });
    await waitFor(() => expect(result.current.items).toHaveLength(1));

    await act(async () => {
      await result.current.toggleChecked(3);
    });

    expect(patched).toMatchObject({ bought: true });
    expect(patched).not.toHaveProperty("checked");
    await waitFor(() => expect(result.current.items[0].checked).toBe(true));
  });

  it("removeItem calls shoppingListApi DELETE and drops the cached item", async () => {
    mockList([
      {
        id: 4,
        name: "Pan",
        quantity: 1,
        unit: "u",
        category: "granos",
        bought: false,
      },
    ]);
    let deleteCalls = 0;
    server.use(
      http.delete(`${ITEMS_URL}4/`, () => {
        deleteCalls += 1;
        return new HttpResponse(null, { status: 204 });
      }),
    );

    const { result } = renderHook(() => useShoppingItems(), {
      wrapper: wrapper(),
    });
    await waitFor(() => expect(result.current.items).toHaveLength(1));

    await act(async () => {
      await result.current.removeItem(4);
    });

    expect(deleteCalls).toBe(1);
    await waitFor(() => expect(result.current.items).toHaveLength(0));
  });

  it("addItem queues a pending op and adds an optimistic item while offline", async () => {
    mockList([]);
    connectivity.online = false;

    const { result } = renderHook(() => useShoppingItems(), {
      wrapper: wrapper(),
    });
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    await act(async () => {
      await result.current.addItem({
        name: "Manzana",
        quantity: 6,
        unit: "unidad",
        category: "frutas",
      });
    });

    expect(savePendingOp).toHaveBeenCalledTimes(1);
    expect(savePendingOp.mock.calls[0][0]).toMatchObject({
      type: "shopping",
      payload: {
        op: "create",
        name: "Manzana",
        idempotency_key: "key-1",
      },
    });
    await waitFor(() =>
      expect(result.current.items.some((i) => i.name === "Manzana")).toBe(true),
    );
  });

  it("removeItem queues a pending op while offline instead of calling DELETE", async () => {
    mockList([
      {
        id: 5,
        name: "Café",
        quantity: 1,
        unit: "kg",
        category: "bebidas",
        bought: false,
      },
    ]);
    let deleteCalls = 0;
    server.use(
      http.delete(`${ITEMS_URL}5/`, () => {
        deleteCalls += 1;
        return new HttpResponse(null, { status: 204 });
      }),
    );

    const { result } = renderHook(() => useShoppingItems(), {
      wrapper: wrapper(),
    });
    await waitFor(() => expect(result.current.items).toHaveLength(1));

    connectivity.online = false;
    await act(async () => {
      await result.current.removeItem(5);
    });

    expect(deleteCalls).toBe(0);
    expect(savePendingOp).toHaveBeenCalledTimes(1);
    expect(savePendingOp.mock.calls[0][0]).toMatchObject({
      type: "shopping",
      payload: { op: "delete", backend_id: 5 },
    });
    await waitFor(() => expect(result.current.items).toHaveLength(0));
  });

  it("queues backend_id and bought when toggled offline", async () => {
    mockList([
      {
        id: 6,
        name: "Tea",
        quantity: 1,
        unit: "box",
        category: "bebidas",
        bought: false,
      },
    ]);
    const { result } = renderHook(() => useShoppingItems(), {
      wrapper: wrapper(),
    });
    await waitFor(() => expect(result.current.items).toHaveLength(1));

    connectivity.online = false;
    await act(async () => {
      await result.current.toggleChecked(6);
    });

    expect(savePendingOp.mock.calls[0][0]).toMatchObject({
      type: "shopping",
      payload: { op: "update", backend_id: 6, bought: true },
    });
    expect(savePendingOp.mock.calls[0][0].payload).not.toHaveProperty(
      "checked",
    );
    await waitFor(() => expect(result.current.items[0].checked).toBe(true));
  });

  it("surfaces a list load failure via isError/error", async () => {
    server.use(
      http.get(ITEMS_URL, () =>
        HttpResponse.json({ detail: "boom" }, { status: 500 }),
      ),
    );

    const { result } = renderHook(() => useShoppingItems(), {
      wrapper: wrapper(),
    });

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.items).toHaveLength(0);
  });
});
