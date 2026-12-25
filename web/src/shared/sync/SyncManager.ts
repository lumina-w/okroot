import { isApiError } from "@/shared/api";
import { connectivityManager } from "@/shared/connectivity/connectivity";
import {
  SYNC_BATCH_MAX,
  syncApi,
  type BatchSyncResponse,
} from "@/shared/sync/syncApi";
import {
  clearOldSyncedOps,
  countPendingOps,
  currentAccountId,
  deleteFailedOps,
  getPendingOps,
  releaseOps,
  requeueFailedOps,
  reserveOps,
  updatePendingOp,
} from "@/shared/db/db";
import { cacheSyncedResult } from "@/shared/sync/cacheSyncedResult";
import { syncStatusActions } from "@/shared/sync/store";
import type { PendingOp } from "@/shared/types/sync";

/** Drop synced ops older than this once a drain completes. */
const SYNCED_TTL_MINUTES = 5;

const RETRY_DELAYS_MS = [1000, 5000, 30000] as const;
const MAX_RETRIES = RETRY_DELAYS_MS.length;

/**
 * The server refused the batch as a whole because of its contents, so sending
 * it again unchanged can never work.
 */
const REJECTED_BATCH_STATUSES = new Set([400, 413, 422]);

type StoredOp = PendingOp & { id: number };

const isStored = (op: PendingOp): op is StoredOp => op.id !== undefined;

export interface SyncSummary {
  syncedCount: number;
  failedCount: number;
  retryScheduledCount: number;
}

const emptySummary = (): SyncSummary => ({
  syncedCount: 0,
  failedCount: 0,
  retryScheduledCount: 0,
});

function addTo(total: SyncSummary, part: SyncSummary): void {
  total.syncedCount += part.syncedCount;
  total.failedCount += part.failedCount;
  total.retryScheduledCount += part.retryScheduledCount;
}

type Listener = (summary: SyncSummary) => void;

export class SyncManager {
  private isRunning = false;
  private currentRun: Promise<SyncSummary> | null = null;
  private listeners = new Set<Listener>();
  private retryTimers = new Set<ReturnType<typeof setTimeout>>();
  /** Consecutive batches that got no verdict on their ops. */
  private outages = 0;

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
      return emptySummary();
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

  /** Gives the rejected ops another set of attempts. */
  async retryFailed(): Promise<SyncSummary> {
    await requeueFailedOps();
    return this.syncAfterCurrent();
  }

  /** Forgets the rejected ops; what they changed is lost. */
  async discardFailed(): Promise<void> {
    await deleteFailedOps();
    syncStatusActions.setError(null);
    await this.refreshStatusCounts();
  }

  private async drain(): Promise<SyncSummary> {
    const account = currentAccountId();
    if (account === null) return emptySummary();
    this.isRunning = true;
    syncStatusActions.setSyncing(true);
    const summary = emptySummary();
    try {
      const pending = (await getPendingOps("pending")).filter(isStored);

      for (let i = 0; i < pending.length; i += SYNC_BATCH_MAX) {
        const ids = pending.slice(i, i + SYNC_BATCH_MAX).map((op) => op.id);
        const outagesBefore = this.outages;
        try {
          const batch = (await reserveOps(ids)).filter(isStored);
          // The request would carry the token of whoever signed in meanwhile.
          if (currentAccountId() !== account) break;
          if (batch.length > 0) addTo(summary, await this.processBatch(batch));
        } finally {
          releaseOps(ids);
        }
        if (this.outages > outagesBefore) break;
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

  private async processBatch(ops: StoredOp[]): Promise<SyncSummary> {
    const summary = emptySummary();
    let response: BatchSyncResponse;
    try {
      response = await syncApi.batchSync(ops);
    } catch (err) {
      return this.handleBatchError(ops, err);
    }
    this.outages = 0;

    for (const item of response.synced) {
      const op = ops[item.index];
      if (!op) continue;
      await cacheSyncedResult(op, item.result).catch(() => {
        /* the next refetch brings it */
      });
      await updatePendingOp(op.id, {
        status: "synced",
        resultId: item.result?.id ?? null,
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
        this.scheduleRetry(nextRetry);
        summary.retryScheduledCount += 1;
      } else {
        await this.markFailed(op, item.error);
        summary.failedCount += 1;
      }
    }
    return summary;
  }

  private async handleBatchError(
    ops: StoredOp[],
    err: unknown,
  ): Promise<SyncSummary> {
    const summary = emptySummary();
    const message =
      isApiError(err) || err instanceof Error ? err.message : "Network error";

    if (isApiError(err) && REJECTED_BATCH_STATUSES.has(err.status)) {
      if (ops.length === 1) {
        await this.markFailed(ops[0], message);
        summary.failedCount = 1;
        return summary;
      }
      // One bad op makes the server refuse all of them: split to isolate it.
      const middle = Math.ceil(ops.length / 2);
      for (const half of [ops.slice(0, middle), ops.slice(middle)]) {
        const outagesBefore = this.outages;
        addTo(summary, await this.processBatch(half));
        if (this.outages > outagesBefore) break;
      }
      return summary;
    }

    // No verdict on the ops themselves (no network, 5xx, expired session): they
    // stay queued without using up their attempts.
    this.outages += 1;
    for (const op of ops) await updatePendingOp(op.id, { error: message });
    if (this.outages <= RETRY_DELAYS_MS.length)
      this.scheduleRetry(this.outages);
    summary.retryScheduledCount = ops.length;
    return summary;
  }

  private async markFailed(op: StoredOp, error?: string): Promise<void> {
    await updatePendingOp(op.id, {
      status: "failed",
      error: error ?? "Max retries exceeded",
    });
  }

  private scheduleRetry(attempt: number): void {
    const timer = setTimeout(
      () => {
        this.retryTimers.delete(timer);
        if (connectivityManager.isOnline()) void this.syncAll();
      },
      RETRY_DELAYS_MS[Math.min(attempt, RETRY_DELAYS_MS.length) - 1],
    );
    this.retryTimers.add(timer);
  }
}

export const syncManager = new SyncManager();
