import { useCallback, useMemo } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { isApiError } from "@/shared/api";
import { shoppingListApi } from "@/shared/api/shoppingListApi";
import { generateIdempotencyKey, savePendingOp } from "@/shared/db/db";
import { connectivityManager } from "@/shared/connectivity/connectivity";
import { shoppingApi } from "@/features/shopping/api/shoppingApi";
import { mapShoppingItems } from "@/features/shopping/mappers/shoppingMapper";
import {
  annotateRotation,
  currentWeekNumber,
  visibleItems as computeVisibleItems,
} from "@/features/shopping/lib/shoppingRotation";
import type { ApiError } from "@/shared/types/http";
import type {
  AddShoppingListItemPayload,
  ShoppingListItem,
  UpdateShoppingListItemPayload,
} from "@/shared/api/shoppingListApi";
import type {
  ShoppingCsvRow,
  ShoppingItem,
  ShoppingItemWithRotation,
} from "@/features/shopping/types/shopping";

const ITEMS_KEY = ["shopping", "items"] as const;
/** Endpoint pending ops replay against once /sync/batch/ drains them. */
export const SHOPPING_ITEMS_ENDPOINT = "/recipes/shopping-list/items/";

export interface UseShoppingItemsResult {
  items: ShoppingItemWithRotation[];
  visibleItems: ShoppingItemWithRotation[];
  weekNumber: number;
  isLoading: boolean;
  /** True once the list is known, from the server or the query cache. */
  isReady: boolean;
  isError: boolean;
  error: ApiError | null;
  addItem: (payload: AddShoppingListItemPayload) => Promise<ShoppingItem>;
  /** Adds each parsed CSV row as its own item; returns how many were added. */
  addItems: (rows: ShoppingCsvRow[]) => Promise<number>;
  toggleChecked: (id: number) => Promise<void>;
  updateQuantity: (id: number, quantity: number) => Promise<void>;
  removeItem: (id: number) => Promise<void>;
  isMutating: boolean;
  refetch: () => void;
}

function optimisticItem(payload: AddShoppingListItemPayload): ShoppingItem {
  return {
    id: -Date.now(),
    name: payload.name,
    quantity: payload.quantity ?? 0,
    unit: payload.unit ?? "",
    category: payload.category ?? "otros",
    checked: false,
  };
}

function fromApiItem(item: ShoppingListItem): ShoppingItem {
  return {
    ...item,
    quantity: item.quantity ?? 0,
    unit: item.unit ?? "",
    category: item.category ?? "otros",
  };
}

function mergeOptimisticUpdate(
  existing: ShoppingItem | undefined,
  id: number,
  payload: UpdateShoppingListItemPayload,
): ShoppingItem {
  const base = existing ?? {
    id,
    name: "",
    quantity: 0,
    unit: "",
    category: "otros",
    checked: false,
  };
  return {
    ...base,
    id,
    ...(payload.name !== undefined ? { name: payload.name } : {}),
    ...(payload.quantity != null ? { quantity: payload.quantity } : {}),
    ...(payload.unit != null ? { unit: payload.unit } : {}),
    ...(payload.category != null ? { category: payload.category } : {}),
    ...(payload.checked !== undefined ? { checked: payload.checked } : {}),
  };
}

/** Queue a pending op so SyncService drains it to /sync/batch/ once online. */
async function enqueue(
  op: "create" | "update" | "delete",
  payload: Record<string, unknown>,
): Promise<void> {
  await savePendingOp({
    idempotencyKey: generateIdempotencyKey(),
    type: "shopping",
    endpoint: SHOPPING_ITEMS_ENDPOINT,
    payload: { op, ...payload },
  });
}

function toSyncPayload(payload: UpdateShoppingListItemPayload) {
  const { checked, ...fields } = payload;
  return {
    ...fields,
    ...(checked !== undefined ? { bought: checked } : {}),
  };
}

/**
 * Persisted shopping-list items (`/recipes/shopping-list/items/`), reading
 * and writing through shared/api/shoppingListApi's CRUD — the one working
 * backend integration for this resource. Online-first: mutations call the
 * API directly and only fall back to the offline pending-ops queue when the
 * call fails or the device is offline (see useDiary.ts for the same shape).
 */
export function useShoppingItems(): UseShoppingItemsResult {
  const queryClient = useQueryClient();
  const weekNumber = currentWeekNumber();

  const itemsQuery = useQuery<ShoppingItem[], ApiError>({
    queryKey: ITEMS_KEY,
    queryFn: () => shoppingApi.listItems().then(mapShoppingItems),
    staleTime: 30 * 1000,
  });

  const items = useMemo(
    () => annotateRotation(itemsQuery.data ?? []),
    [itemsQuery.data],
  );
  const visible = useMemo(
    () => computeVisibleItems(items, weekNumber),
    [items, weekNumber],
  );

  const addMutation = useMutation<
    ShoppingItem,
    ApiError,
    AddShoppingListItemPayload
  >({
    mutationFn: async (payload) => {
      const itemIdempotencyKey = generateIdempotencyKey();
      if (!connectivityManager.isOnline()) {
        await enqueue("create", {
          ...payload,
          idempotency_key: itemIdempotencyKey,
        });
        return optimisticItem(payload);
      }
      try {
        return fromApiItem(
          await shoppingListApi.addShoppingItem(payload, itemIdempotencyKey),
        );
      } catch (err) {
        if (isApiError(err) && err.status === 0) {
          await enqueue("create", {
            ...payload,
            idempotency_key: itemIdempotencyKey,
          });
        }
        throw err;
      }
    },
    onSuccess: (item) => {
      queryClient.setQueryData<ShoppingItem[]>(ITEMS_KEY, (prev) => [
        ...(prev ?? []),
        item,
      ]);
    },
  });

  const updateMutation = useMutation<
    ShoppingItem,
    ApiError,
    { id: number; payload: UpdateShoppingListItemPayload }
  >({
    mutationFn: async ({ id, payload }) => {
      if (!connectivityManager.isOnline()) {
        await enqueue("update", {
          backend_id: id,
          ...toSyncPayload(payload),
        });
        const existing = queryClient
          .getQueryData<ShoppingItem[]>(ITEMS_KEY)
          ?.find((it) => it.id === id);
        return mergeOptimisticUpdate(existing, id, payload);
      }
      try {
        return fromApiItem(
          await shoppingListApi.updateShoppingItem(id, payload),
        );
      } catch (err) {
        if (isApiError(err) && err.status === 0) {
          await enqueue("update", {
            backend_id: id,
            ...toSyncPayload(payload),
          });
        }
        throw err;
      }
    },
    onSuccess: (item) => {
      queryClient.setQueryData<ShoppingItem[]>(ITEMS_KEY, (prev) =>
        (prev ?? []).map((it) => (it.id === item.id ? item : it)),
      );
    },
  });

  const deleteMutation = useMutation<number, ApiError, number>({
    mutationFn: async (id) => {
      if (!connectivityManager.isOnline()) {
        await enqueue("delete", { backend_id: id });
        return id;
      }
      try {
        await shoppingListApi.deleteShoppingItem(id);
        return id;
      } catch (err) {
        if (isApiError(err) && err.status === 0) {
          await enqueue("delete", { backend_id: id });
        }
        throw err;
      }
    },
    onSuccess: (id) => {
      queryClient.setQueryData<ShoppingItem[]>(ITEMS_KEY, (prev) =>
        (prev ?? []).filter((it) => it.id !== id),
      );
    },
  });

  const addItem = useCallback(
    (payload: AddShoppingListItemPayload) => addMutation.mutateAsync(payload),
    [addMutation],
  );

  const addItems = useCallback(
    async (rows: ShoppingCsvRow[]): Promise<number> => {
      for (const row of rows) {
        await addMutation.mutateAsync({
          name: row.name,
          quantity: row.quantity,
          unit: row.unit,
          category: row.category,
        });
      }
      return rows.length;
    },
    [addMutation],
  );

  const toggleChecked = useCallback(
    async (id: number) => {
      const current = items.find((i) => i.id === id);
      if (!current) return;
      await updateMutation.mutateAsync({
        id,
        payload: { checked: !current.checked },
      });
    },
    [items, updateMutation],
  );

  const updateQuantity = useCallback(
    async (id: number, quantity: number) => {
      if (quantity <= 0) return;
      await updateMutation.mutateAsync({ id, payload: { quantity } });
    },
    [updateMutation],
  );

  const removeItem = useCallback(
    async (id: number) => {
      await deleteMutation.mutateAsync(id);
    },
    [deleteMutation],
  );

  return {
    items,
    visibleItems: visible,
    weekNumber,
    isLoading: itemsQuery.isLoading,
    isReady: itemsQuery.data !== undefined,
    isError: itemsQuery.isError,
    error: itemsQuery.error ?? null,
    addItem,
    addItems,
    toggleChecked,
    updateQuantity,
    removeItem,
    isMutating:
      addMutation.isPending ||
      updateMutation.isPending ||
      deleteMutation.isPending,
    refetch: () => void itemsQuery.refetch(),
  };
}
