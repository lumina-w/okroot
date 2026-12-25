import { useCallback, useMemo } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { shoppingListApi } from "@/shared/api/shoppingListApi";
import {
  dropPendingOps,
  generateIdempotencyKey,
  getCachedShoppingList,
  getPendingOp,
  getQueuedOps,
  replacePendingOp,
  savePendingOp,
  saveShoppingListToCache,
  type NewPendingOp,
} from "@/shared/db/db";
import { isNetworkError, sendOrQueue } from "@/shared/sync/sendOrQueue";
import { syncService } from "@/shared/sync/syncService";
import { shoppingApi } from "@/features/shopping/api/shoppingApi";
import { mapShoppingItems } from "@/features/shopping/mappers/shoppingMapper";
import {
  applyPendingItems,
  editsItem,
  itemFromCreateOp,
  patchItem,
  targetsItem,
  type ItemRef,
} from "@/features/shopping/lib/pendingShopping";
import {
  annotateRotation,
  currentWeekNumber,
  visibleItems as computeVisibleItems,
} from "@/features/shopping/lib/shoppingRotation";
import type { ApiError } from "@/shared/types/http";
import type { PendingOp } from "@/shared/types/sync";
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

function fromApiItem(item: ShoppingListItem): ShoppingItem {
  return {
    ...item,
    quantity: item.quantity ?? 0,
    unit: item.unit ?? "",
    category: item.category ?? "otros",
  };
}

async function loadItems(): Promise<ShoppingItem[]> {
  let items: ShoppingItem[];
  try {
    items = mapShoppingItems(await shoppingApi.listItems());
    await saveShoppingListToCache(items).catch(() => {});
  } catch (err) {
    const cached = isNetworkError(err)
      ? await getCachedShoppingList().catch(() => undefined)
      : undefined;
    if (!cached) throw err;
    items = cached;
  }
  return applyPendingItems(
    items,
    await getQueuedOps("shopping").catch(() => []),
  );
}

/**
 * An item still in the queue has a temporary id, and may have been synced
 * since it was drawn: its create op, kept for a few minutes, tells which.
 */
async function resolveItem(
  id: number,
  known: ShoppingItem | undefined,
): Promise<ItemRef> {
  if (id > 0) return { backendId: id, key: known?.idempotencyKey };
  const create = await getPendingOp(-id);
  if (!create) {
    const gone: ApiError = {
      status: 404,
      code: "not_found",
      message: "Este producto cambió. Actualiza la lista e intenta de nuevo.",
    };
    throw gone;
  }
  return {
    key: String(create.payload.idempotency_key),
    ...(create.status === "synced" && typeof create.resultId === "number"
      ? { backendId: create.resultId }
      : {}),
  };
}

const refPayload = ({ backendId, key }: ItemRef) => ({
  ...(backendId !== undefined ? { backend_id: backendId } : {}),
  ...(key ? { idempotency_key: key } : {}),
});

const shoppingOp = (payload: Record<string, unknown>): NewPendingOp => ({
  idempotencyKey: generateIdempotencyKey(),
  type: "shopping",
  endpoint: SHOPPING_ITEMS_ENDPOINT,
  payload,
});

function toSyncPayload(payload: UpdateShoppingListItemPayload) {
  const { checked, ...fields } = payload;
  return {
    ...fields,
    ...(checked !== undefined ? { bought: checked } : {}),
  };
}

/**
 * Persisted shopping-list items (`/recipes/shopping-list/items/`), reading
 * and writing through shared/api/shoppingListApi's CRUD, the one working
 * backend integration for this resource. Online-first: mutations call the
 * API directly and are queued when it cannot be reached (see useDiary.ts for
 * the same shape).
 */
export function useShoppingItems(): UseShoppingItemsResult {
  const queryClient = useQueryClient();
  const weekNumber = currentWeekNumber();

  const itemsQuery = useQuery<ShoppingItem[], ApiError>({
    queryKey: ITEMS_KEY,
    queryFn: loadItems,
    staleTime: 30 * 1000,
    // What is on screen may be the device copy, however recent.
    refetchOnReconnect: "always",
  });

  const items = useMemo(
    () => annotateRotation(itemsQuery.data ?? []),
    [itemsQuery.data],
  );
  const visible = useMemo(
    () => computeVisibleItems(items, weekNumber),
    [items, weekNumber],
  );

  const findItem = (id: number): ShoppingItem | undefined =>
    queryClient
      .getQueryData<ShoppingItem[]>(ITEMS_KEY)
      ?.find((it) => it.id === id);

  const addMutation = useMutation<
    ShoppingItem,
    ApiError,
    AddShoppingListItemPayload
  >({
    mutationFn: async (payload) => {
      const itemKey = generateIdempotencyKey();
      return sendOrQueue({
        send: async () => ({
          ...fromApiItem(await shoppingListApi.addShoppingItem(payload, itemKey)),
          idempotencyKey: itemKey,
        }),
        queue: async () => {
          const op = shoppingOp({
            op: "create",
            ...payload,
            idempotency_key: itemKey,
          });
          return itemFromCreateOp(await savePendingOp(op), op.payload);
        },
      });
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
      const known = findItem(id);
      const ref = await resolveItem(id, known);
      const { backendId } = ref;
      const sameItem = (op: PendingOp) => editsItem(op, ref);
      // Sent directly, this change would be overwritten by an older queued one.
      const queueOnly =
        backendId === undefined ||
        (await getQueuedOps("shopping").catch(() => [])).some((op) =>
          targetsItem(op, ref),
        );
      const item = await sendOrQueue({
        queueOnly,
        send: async () => {
          const saved = fromApiItem(
            await shoppingListApi.updateShoppingItem(backendId ?? id, payload),
          );
          await dropPendingOps("shopping", sameItem).catch(() => {});
          return { ...saved, idempotencyKey: ref.key };
        },
        queue: async () => {
          const changes = toSyncPayload(payload);
          await replacePendingOp("shopping", sameItem, (replaced) =>
            shoppingOp(
              Object.assign(
                {},
                ...replaced.map((op) => op.payload),
                { op: "update", ...refPayload(ref) },
                changes,
              ) as Record<string, unknown>,
            ),
          );
          return patchItem(known ?? itemFromCreateOp(-id, {}), changes);
        },
      });
      if (queueOnly) void syncService.sync();
      return item;
    },
    onSuccess: (item, { id }) => {
      queryClient.setQueryData<ShoppingItem[]>(ITEMS_KEY, (prev) =>
        (prev ?? []).map((it) => (it.id === id ? item : it)),
      );
    },
  });

  const deleteMutation = useMutation<number, ApiError, number>({
    mutationFn: async (id) => {
      const ref = await resolveItem(id, findItem(id));
      const { backendId } = ref;
      const sameItem = (op: PendingOp) => targetsItem(op, ref);
      const queueOnly = backendId === undefined;
      await sendOrQueue({
        queueOnly,
        send: async () => {
          await shoppingListApi.deleteShoppingItem(backendId ?? id);
          await dropPendingOps("shopping", sameItem).catch(() => {});
        },
        // Queued even when it drops the create: that one may have reached the
        // server before its connection was lost.
        queue: async () => {
          await replacePendingOp(
            "shopping",
            sameItem,
            shoppingOp({ op: "delete", ...refPayload(ref) }),
          );
        },
      });
      if (queueOnly) void syncService.sync();
      return id;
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
