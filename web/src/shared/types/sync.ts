export type SyncOpType = "scan" | "meal" | "favorite" | "shopping";
export type SyncOpStatus = "pending" | "synced" | "failed";

export interface PendingOp {
  id?: number;
  idempotencyKey: string;
  type: SyncOpType;
  endpoint?: string;
  payload: Record<string, unknown>;
  status: SyncOpStatus;
  resultId?: number | string | null;
  error?: string | null;
  retryCount: number;
  createdAt: Date;
  syncedAt?: Date | null;
}

export interface SyncOperationRequest {
  type: SyncOpType;
  endpoint?: string;
  payload: Record<string, unknown>;
  idempotency_key: string;
}

export interface SyncBatchRequest {
  operations: SyncOperationRequest[];
}

export interface SyncedItem {
  index: number;
  idempotency_key: string;
  result?: { id?: number | string; [key: string]: unknown } | null;
}

export interface FailedItem {
  index: number;
  idempotency_key: string;
  error: string;
}

export interface SyncBatchResponse {
  synced: SyncedItem[];
  failed: FailedItem[];
}
