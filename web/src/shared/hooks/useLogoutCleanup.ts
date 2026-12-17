import { useCallback } from "react";
import { clearUserData } from "@/shared/db/db";
import { syncStatusActions } from "@/shared/sync/store";
import { subscriptionActions } from "@/features/payments/stores/subscription";

/**
 * Centralized logout cleanup — clears DB, sync state, and subscription state.
 * Consolidates cross-feature cleanup in one shared hook.
 */
export function useLogoutCleanup() {
  return useCallback(async () => {
    await clearUserData().catch(() => {});
    syncStatusActions.reset();
    subscriptionActions.reset();
  }, []);
}
