import { useCallback, useState } from "react";

import { connectivityManager } from "@/shared/connectivity/connectivity";
import {
  generateIdempotencyKey,
  getPendingOps,
  getPendingOpsByKeys,
  savePendingOps,
} from "@/shared/db/db";
import { syncManager } from "@/shared/sync/SyncManager";
import {
  SHOPPING_ITEMS_ENDPOINT,
  useShoppingItems,
} from "@/features/shopping/hooks/useShoppingItems";

const NAME_MAX = 255;

export interface AddIngredientsResult {
  added: string[];
  /** Already in the list, or already waiting to be sent. */
  skipped: string[];
  /** Offline: stored on the device until the connection returns. */
  queued: string[];
  /** Sent, but the server did not store them. */
  failed: string[];
}

const nameKey = (name: string): string => name.trim().toLowerCase();

async function queuedNames(): Promise<string[]> {
  const pending = await getPendingOps("pending");
  return pending
    .filter((op) => op.type === "shopping" && op.payload.op === "create")
    .map((op) => String(op.payload.name ?? ""));
}

/** Adds recipe ingredients to the persisted list in one sync batch. */
export function useAddIngredientsToList() {
  const { items, isReady, isError } = useShoppingItems();
  const [isAdding, setIsAdding] = useState(false);

  const addIngredients = useCallback(
    async (names: string[]): Promise<AddIngredientsResult> => {
      setIsAdding(true);
      try {
        const taken = new Set(
          [...items.map((i) => i.name), ...(await queuedNames())].map(nameKey),
        );
        const skipped: string[] = [];
        const fresh: { name: string; key: string }[] = [];
        for (const raw of names) {
          const name = raw.trim().slice(0, NAME_MAX);
          if (!name) continue;
          if (taken.has(nameKey(name))) {
            skipped.push(name);
            continue;
          }
          taken.add(nameKey(name));
          fresh.push({ name, key: generateIdempotencyKey() });
        }

        const result: AddIngredientsResult = {
          added: [],
          skipped,
          queued: [],
          failed: [],
        };
        if (fresh.length === 0) return result;

        await savePendingOps(
          fresh.map(({ name, key }) => ({
            idempotencyKey: key,
            type: "shopping",
            endpoint: SHOPPING_ITEMS_ENDPOINT,
            payload: {
              op: "create",
              name,
              quantity: 1,
              unit: "unidad",
              category: "otros",
              idempotency_key: key,
            },
          })),
        );
        if (!connectivityManager.isOnline()) {
          result.queued = fresh.map((f) => f.name);
          return result;
        }

        // The sync summary also counts unrelated queued ops, so the outcome is
        // read from each of our own rows.
        await syncManager.syncAfterCurrent();
        const rows = await getPendingOpsByKeys(fresh.map((f) => f.key));
        const synced = new Set(
          rows
            .filter((op) => op.status === "synced")
            .map((op) => op.idempotencyKey),
        );
        for (const { name, key } of fresh) {
          (synced.has(key) ? result.added : result.failed).push(name);
        }
        return result;
      } finally {
        setIsAdding(false);
      }
    },
    [items],
  );

  return { addIngredients, isAdding, isReady, isListError: isError };
}
