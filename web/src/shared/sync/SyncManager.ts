import { SYNC_BATCH_MAX, syncApi } from "@/shared/sync/syncApi";
import {
  clearOldSyncedOps,
  countPendingOps,
  getPendingOps,
  updatePendingOp,
} from "@/shared/db/db";
import { syncStatusActions } from "@/shared/sync/store";
import type { PendingOp } from "@/shared/types/sync";

/** Drop synced ops older than this once a drain completes. */
const SYNCED_TTL_MINUTES = 5;

const RETRY_DELAYS_MS = [1000, 5000, 30000] as const;
const MAX_RETRIES = RETRY_DELAYS_MS.length;

export interface SyncSummary {
  syncedCount: number;
  failedCount: number;
  retryScheduledCount: number;
}

type Listener = (summary: SyncSummary) => void;

export class SyncManager {
  private isRunning = false;
  private currentRun: Promise<SyncSummary> | null = null;
  private listeners = new Set<Listener>();
  private retryTimers = new Set<ReturnType<typeof setTimeout>>();

  onSync(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  isBusy(): boolean {
    return this.isRunning;
  }

  /** Drains all `pending` ops in FIFO order, in chunks of SYNC_BATCH_MAX. */
  async syncAll(): Promise<SyncSummary> {
    if (this.isRunning) {
      return { syncedCount: 0, failedCount: 0, retryScheduledCount: 0 };
    }
    this.currentRun = this.drain();
    return this.currentRun;
  }

  /**
   * Like {@link syncAll}, but never skipped: a drain already running may have
   * read the queue before the caller's ops were stored, so wait for it and
   * drain again.
   */
  async syncAfterCurrent(): Promise<SyncSummary> {
    while (this.isRunning) {
      try {
        await this.currentRun;
      } catch {
        /* that failure belongs to whoever started the run */
      }
    }
    return this.syncAll();
  }

  private async drain(): Promise<SyncSummary> {
    this.isRunning = true;
    syncStatusActions.setSyncing(true);
    const summary: SyncSummary = {
      syncedCount: 0,
      failedCount: 0,
      retryScheduledCount: 0,
    };
    try {
      const pending = (await getPendingOps("pending"))
        .filter(
          (op): op is PendingOp & { id: number } => typeof op.id === "number",
        )
        .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());

      for (let i = 0; i < pending.length; i += SYNC_BATCH_MAX) {
        const batch = pending.slice(i, i + SYNC_BATCH_MAX);
        const result = await this.processBatch(batch);
        summary.syncedCount += result.syncedCount;
        summary.failedCount += result.failedCount;
        summary.retryScheduledCount += result.retryScheduledCount;
      }

      if (summary.syncedCount > 0) syncStatusActions.markSynced();
      syncStatusActions.setError(
        summary.failedCount > 0
          ? `${summary.failedCount} operación(es) fallaron`
          : null,
      );
      try {
        await clearOldSyncedOps(SYNCED_TTL_MINUTES);
      } catch {
        /* cleanup is best-effort — never fail the sync over it */
      }
    } finally {
      this.isRunning = false;
      syncStatusActions.setSyncing(false);
      await this.refreshStatusCounts();
      this.notify(summary);
    }
    return summary;
  }

  /** Push current pending/failed counts into the reactive sync store. */
  private async refreshStatusCounts(): Promise<void> {
    try {
      const [pending, failed] = await Promise.all([
        countPendingOps("pending"),
        countPendingOps("failed"),
      ]);
      syncStatusActions.setCounts(pending, failed);
    } catch {
      /* IndexedDB may be unavailable (SSR / teardown) — leave counts as-is */
    }
  }

  /** Cancel pending retry timers (test teardown / app shutdown). */
  cancelScheduledRetries(): void {
    for (const t of this.retryTimers) clearTimeout(t);
    this.retryTimers.clear();
  }

  private notify(summary: SyncSummary): void {
    for (const l of this.listeners) {
      try {
        l(summary);
      } catch {
        /* ignore listener error */
      }
    }
  }

  private async processBatch(
    ops: (PendingOp & { id: number })[],
  ): Promise<SyncSummary> {
    const summary: SyncSummary = {
      syncedCount: 0,
      failedCount: 0,
      retryScheduledCount: 0,
    };
    try {
      const response = await syncApi.batchSync(ops);

      for (const item of response.synced) {
        const op = ops[item.index];
        if (!op) continue;
        const rid =
          item.result && typeof item.result === "object" && "id" in item.result
            ? (item.result.id ?? null)
            : null;
        await updatePendingOp(op.id, {
          status: "synced",
          resultId: rid,
          syncedAt: new Date(),
          error: null,
        });
        summary.syncedCount += 1;
      }

      for (const item of response.failed) {
        const op = ops[item.index];
        if (!op) continue;
        const nextRetry = op.retryCount + 1;
        if (nextRetry < MAX_RETRIES) {
          await updatePendingOp(op.id, {
            retryCount: nextRetry,
            error: item.error,
          });
          this.scheduleRetry(op.id, nextRetry);
          summary.retryScheduledCount += 1;
        } else {
          await updatePendingOp(op.id, {
            status: "failed",
            error: item.error ?? "Max retries exceeded",
            syncedAt: new Date(),
          });
          summary.failedCount += 1;
        }
      }
    } catch (err) {
      // Whole-batch failure (network / 5xx) — retry each op individually.
      const message = err instanceof Error ? err.message : "Network error";
      for (const op of ops) {
        const nextRetry = op.retryCount + 1;
        if (nextRetry < MAX_RETRIES) {
          await updatePendingOp(op.id, {
            retryCount: nextRetry,
            error: message,
          });
          this.scheduleRetry(op.id, nextRetry);
          summary.retryScheduledCount += 1;
        } else {
          await updatePendingOp(op.id, {
            status: "failed",
            error: "Max retries exceeded",
            syncedAt: new Date(),
          });
          summary.failedCount += 1;
        }
      }
    }
    return summary;
  }

  private scheduleRetry(_opId: number, nextRetry: number): void {
    const delay =
      RETRY_DELAYS_MS[Math.min(nextRetry - 1, RETRY_DELAYS_MS.length - 1)];
    const timer = setTimeout(() => {
      this.retryTimers.delete(timer);
      void this.syncAll();
    }, delay);
    this.retryTimers.add(timer);
  }
}

export const syncManager = new SyncManager();
