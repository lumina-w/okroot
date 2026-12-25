import { connectivityManager } from "@/shared/connectivity/connectivity";
import { adoptUnownedOps } from "@/shared/db/db";
import { syncManager } from "@/shared/sync/SyncManager";

const SYNC_INTERVAL_MS = 30_000;

/**
 * App-lifetime sync lifecycle. Owns *when* to drain the pending-op queue;
 * the actual batch logic lives in the single {@link syncManager} engine
 * (correct `/sync/batch/` contract + retry timers). Started once in App.tsx.
 */
class SyncService {
  private syncInterval: ReturnType<typeof setInterval> | null = null;
  private unsubscribeConnectivity: (() => void) | null = null;

  start(): void {
    if (this.unsubscribeConnectivity || this.syncInterval) return;

    this.unsubscribeConnectivity = connectivityManager.subscribe((state) => {
      if (state === "online") void syncManager.syncAll();
    });

    this.syncInterval = setInterval(() => {
      if (connectivityManager.isOnline()) void syncManager.syncAll();
    }, SYNC_INTERVAL_MS);

    void adoptUnownedOps()
      .catch(() => {
        /* IndexedDB unavailable: there is no queue to adopt */
      })
      .then(() => this.sync());
  }

  stop(): void {
    if (this.syncInterval) {
      clearInterval(this.syncInterval);
      this.syncInterval = null;
    }
    if (this.unsubscribeConnectivity) {
      this.unsubscribeConnectivity();
      this.unsubscribeConnectivity = null;
    }
    syncManager.cancelScheduledRetries();
  }

  /** Drain now if online, including ops queued during a drain in flight. */
  async sync(): Promise<void> {
    if (connectivityManager.isOnline()) await syncManager.syncAfterCurrent();
  }

  /** Alias kept for existing callers. */
  forceSyncNow(): Promise<void> {
    return this.sync();
  }
}

export const syncService = new SyncService();
