import { create } from "zustand";
import { useShallow } from "zustand/react/shallow";

/**
 * Reactive sync status, separate from the diary/recipes/insights stores.
 * Fed by {@link syncManager}; read in the UI via {@link useSyncStatus}.
 */
export interface SyncStatusState {
  /** A batch drain is in flight. */
  syncing: boolean;
  /** Ops still queued (status === 'pending'). */
  pending_count: number;
  /** Ops that exhausted their retries (status === 'failed'). */
  failed_count: number;
  /** Timestamp of the last op that synced successfully. */
  last_synced: Date | null;
  /** Last sync error message (4xx / max-retries), else null. */
  error: string | null;
}

interface SyncStatusActions {
  setSyncing: (syncing: boolean) => void;
  setCounts: (pending: number, failed: number) => void;
  markSynced: (at?: Date) => void;
  setError: (error: string | null) => void;
  reset: () => void;
}

const initial: SyncStatusState = {
  syncing: false,
  pending_count: 0,
  failed_count: 0,
  last_synced: null,
  error: null,
};

export const useSyncStatusStore = create<SyncStatusState & SyncStatusActions>(
  (set) => ({
    ...initial,
    setSyncing: (syncing) => set({ syncing }),
    setCounts: (pending_count, failed_count) =>
      set({ pending_count, failed_count }),
    markSynced: (at = new Date()) => set({ last_synced: at }),
    setError: (error) => set({ error }),
    reset: () => set({ ...initial }),
  }),
);

/** Non-React accessor for the sync engine. */
export const syncStatusActions = {
  setSyncing: (v: boolean) => useSyncStatusStore.getState().setSyncing(v),
  setCounts: (p: number, f: number) =>
    useSyncStatusStore.getState().setCounts(p, f),
  markSynced: (at?: Date) => useSyncStatusStore.getState().markSynced(at),
  setError: (e: string | null) => useSyncStatusStore.getState().setError(e),
  reset: () => useSyncStatusStore.getState().reset(),
};

export interface SyncStatus {
  syncing: boolean;
  pending_count: number;
  failed_count: number;
  last_synced: Date | null;
  error: string | null;
}

/** Subscribe to the live sync status in a component. */
export const useSyncStatus = (): SyncStatus =>
  useSyncStatusStore(
    useShallow((s) => ({
      syncing: s.syncing,
      pending_count: s.pending_count,
      failed_count: s.failed_count,
      last_synced: s.last_synced,
      error: s.error,
    })),
  );
