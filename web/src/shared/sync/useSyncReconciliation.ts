import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";

import { useAuthStore } from "@/features/auth/stores/auth";
import { currentAccountId, purgeTemporaryRows } from "@/shared/db/db";
import { syncManager } from "@/shared/sync/SyncManager";

/** Everything a queued op can change on the server, by query key prefix. */
const AFFECTED_KEYS = [
  ["diary"],
  ["health"],
  ["insights"],
  ["market"],
  ["shopping"],
  ["recipes"],
  ["recipe"],
  ["scans"],
  ["subscription"],
];

/** Lists that show queued rows under a temporary (negative) id. */
const KEYS_WITH_TEMPORARY_ROWS = [
  ["diary", "day"],
  ["shopping", "items"],
];

/**
 * Offline-first reconciliation. Once a batch drains the server is the source of
 * truth: refetching replaces the temporary rows with the real ones, and drops
 * the changes the server rejected. It also keeps one account's data from being
 * shown to the next one that signs in without a page reload.
 *
 * Mount once, high in the tree (inside QueryClientProvider).
 */
export function useSyncReconciliation(): void {
  const queryClient = useQueryClient();

  useEffect(
    () =>
      syncManager.onSync((summary) => {
        if (summary.syncedCount + summary.failedCount === 0) return;
        void purgeTemporaryRows().catch(() => {});
        for (const queryKey of KEYS_WITH_TEMPORARY_ROWS)
          queryClient.removeQueries({ queryKey, type: "inactive" });
        for (const queryKey of AFFECTED_KEYS)
          void queryClient.invalidateQueries({ queryKey });
      }),
    [queryClient],
  );

  useEffect(() => {
    let last = currentAccountId();
    return useAuthStore.subscribe(() => {
      const next = currentAccountId();
      if (next === null || next === last) return;
      if (last !== null) {
        queryClient.removeQueries({ type: "inactive" });
        void queryClient.resetQueries({ type: "active" });
      }
      last = next;
    });
  }, [queryClient]);
}
