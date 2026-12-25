import { request, apiRoutes, unwrapData } from "@/shared/api";
import type { PendingOp } from "@/shared/types/sync";

export const SYNC_BATCH_MAX = 100;

export interface BatchSyncItem {
  index: number;
  idempotency_key?: string;
  result?: { id?: number | string | null; [key: string]: unknown } | null;
}

export interface BatchSyncError {
  index: number;
  error?: string;
}

export interface BatchSyncResponse {
  synced: BatchSyncItem[];
  failed: BatchSyncError[];
}

export const syncApi = {
  batchSync(ops: PendingOp[]): Promise<BatchSyncResponse> {
    if (ops.length > SYNC_BATCH_MAX) {
      throw new Error(`Batch exceeds max ${SYNC_BATCH_MAX} operations`);
    }
    return request<unknown>(apiRoutes.sync.batch, {
      method: "POST",
      skipGlobalLoader: true,
      body: {
        operations: ops.map((op) => ({
          idempotency_key: op.idempotencyKey,
          type: op.type,
          endpoint: op.endpoint,
          payload: op.payload,
        })),
      },
    }).then((r) => unwrapData<BatchSyncResponse>(r));
  },
};
