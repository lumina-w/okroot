import { afterEach, describe, expect, it, beforeEach } from "vitest";
import { renderHook, waitFor, act } from "@testing-library/react";
import { http, HttpResponse } from "msw";

import { useShoppingItems } from "@/features/shopping/hooks/useShoppingItems";
import { getPendingOps } from "@/shared/db/db";
import { appWrapper, dropConnection, goOffline, goOnline } from "@/test/offline";
import { initAuthBridge, API_BASE_URL } from "@/shared/api";
import { useAuthStore } from "@/features/auth/stores/auth";
import { mapUserProfileToUser } from "@/features/auth/mappers/userMapper";
import { server } from "@/test/mocks/server";
import { fakeProfile } from "@/test/mocks/handlers";

initAuthBridge();

const UUID = /^[0-9a-f-]{36}$/;
const queued = () => getPendingOps("pending");
const ITEMS_URL = `${API_BASE_URL}/recipes/shopping-list/items/`;

const wrapper = () => appWrapper();

function mockList(items: unknown[]) {
  server.use(http.get(ITEMS_URL, () => HttpResponse.json({ data: { items } })));
}

afterEach(goOnline);

describe("useShoppingItems", () => {
  beforeEach(() => {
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
      idempotency_key: expect.stringMatching(UUID),
    });
    expect(await queued()).toEqual([]);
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
    const { result } = renderHook(() => useShoppingItems(), {
      wrapper: wrapper(),
    });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    act(goOffline);

    await act(async () => {
      await result.current.addItem({
        name: "Manzana",
        quantity: 6,
        unit: "unidad",
        category: "frutas",
      });
    });

    const ops = await queued();
    expect(ops).toHaveLength(1);
    expect(ops[0]).toMatchObject({
      type: "shopping",
      payload: {
        op: "create",
        name: "Manzana",
        idempotency_key: expect.stringMatching(UUID),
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

    act(goOffline);
    await act(async () => {
      await result.current.removeItem(5);
    });

    expect(deleteCalls).toBe(0);
    const ops = await queued();
    expect(ops).toHaveLength(1);
    expect(ops[0]).toMatchObject({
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

    act(goOffline);
    await act(async () => {
      await result.current.toggleChecked(6);
    });

    const ops = await queued();
    expect(ops[0]).toMatchObject({
      type: "shopping",
      payload: { op: "update", backend_id: 6, bought: true },
    });
    expect(ops[0].payload).not.toHaveProperty("checked");
    await waitFor(() => expect(result.current.items[0].checked).toBe(true));
  });

  it("saves an item once when the connection drops mid-request", async () => {
    mockList([]);
    const { result } = renderHook(() => useShoppingItems(), {
      wrapper: wrapper(),
    });
    await waitFor(() => expect(result.current.isReady).toBe(true));
    let sentKey: unknown;
    dropConnection();
    server.use(
      http.post(ITEMS_URL, async ({ request }) => {
        sentKey = ((await request.json()) as Record<string, unknown>)
          .idempotency_key;
        return HttpResponse.error();
      }),
    );

    await act(async () => {
      await result.current.addItem({
        name: "Pera",
        quantity: 1,
        unit: "unidad",
        category: "frutas",
      });
    });
    const ops = await queued();
    expect(ops).toHaveLength(1);
    expect(ops[0].payload.idempotency_key).toBe(sentKey);
  });

  it("shows the last downloaded list, with queued changes, offline", async () => {
    mockList([
      { id: 1, name: "Arroz", quantity: 1, unit: "kg", category: "granos", bought: false },
    ]);
    const online = renderHook(() => useShoppingItems(), { wrapper: wrapper() });
    await waitFor(() => expect(online.result.current.items).toHaveLength(1));
    act(goOffline);
    await act(() => online.result.current.toggleChecked(1));

    const reopened = renderHook(() => useShoppingItems(), {
      wrapper: wrapper(),
    });
    await waitFor(() =>
      expect(reopened.result.current.items).toEqual([
        expect.objectContaining({ name: "Arroz", checked: true }),
      ]),
    );
  });

  it("changes and deletes an item that was never sent, by its key", async () => {
    mockList([]);
    const { result } = renderHook(() => useShoppingItems(), {
      wrapper: wrapper(),
    });
    await waitFor(() => expect(result.current.isReady).toBe(true));
    act(goOffline);
    await act(async () => {
      await result.current.addItem({
        name: "Pera",
        quantity: 1,
        unit: "unidad",
        category: "frutas",
      });
    });
    await waitFor(() => expect(result.current.items).toHaveLength(1));
    const { id } = result.current.items[0];
    const key = (await queued())[0].payload.idempotency_key;

    await act(() => result.current.toggleChecked(id));
    await act(() => result.current.updateQuantity(id, 4));
    expect((await queued()).map((op) => op.payload)).toEqual([
      expect.objectContaining({ op: "create" }),
      { op: "update", idempotency_key: key, bought: true, quantity: 4 },
    ]);
    await waitFor(() =>
      expect(result.current.items[0]).toMatchObject({
        checked: true,
        quantity: 4,
      }),
    );

    await act(() => result.current.removeItem(id));
    expect((await queued()).map((op) => op.payload)).toEqual([
      { op: "delete", idempotency_key: key },
    ]);
    await waitFor(() => expect(result.current.items).toEqual([]));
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
