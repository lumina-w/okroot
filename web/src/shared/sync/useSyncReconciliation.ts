import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";

import { syncManager } from "@/shared/sync/SyncManager";

/**
 * Offline-first reconciliation: once a batch drains successfully, the server is
 * the source of truth. Invalidate the affected queries so React Query refetches
 * and the optimistic rows (negative client ids) are replaced by the real server
 * rows — giving them their real ids without a manual Dexie primary-key swap.
 *
 * Mount once, high in the tree (inside QueryClientProvider).
 */
export function useSyncReconciliation(): void {
  const queryClient = useQueryClient();

  useEffect(() => {
    const off = syncManager.onSync((summary) => {
      if (summary.syncedCount === 0) return;
      // Prefix match: ['diary'] covers day + week; ['recipes'] covers favorites.
      void queryClient.invalidateQueries({ queryKey: ["diary"] });
      void queryClient.invalidateQueries({ queryKey: ["recipes"] });
      void queryClient.invalidateQueries({ queryKey: ["shopping"] });
    });
    return off;
  }, [queryClient]);
}
