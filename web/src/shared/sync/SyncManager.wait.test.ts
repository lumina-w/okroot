import { beforeEach, describe, expect, it, vi } from "vitest";

import type { PendingOp } from "@/shared/types/sync";

const mem = vi.hoisted(() => ({ rows: [] as PendingOp[] }));

// happy-dom has no IndexedDB, so the queue lives in memory here.
vi.mock("@/shared/db/db", () => ({
  getPendingOps: async (status: string) =>
    mem.rows.filter((r) => r.status === status),
  countPendingOps: async (status: string) =>
    mem.rows.filter((r) => r.status === status).length,
  updatePendingOp: async (id: number, patch: Partial<PendingOp>) => {
    mem.rows = mem.rows.map((r) => (r.id === id ? { ...r, ...patch } : r));
  },
  clearOldSyncedOps: async () => 0,
}));

import { SyncManager } from "@/shared/sync/SyncManager";
import { syncApi } from "@/shared/sync/syncApi";

const op = (id: number): PendingOp => ({
  id,
  idempotencyKey: `k-${id}`,
  type: "shopping",
  payload: {},
  status: "pending",
  retryCount: 0,
  createdAt: new Date(id),
});

describe("SyncManager.syncAfterCurrent", () => {
  beforeEach(() => {
    mem.rows = [op(1)];
  });

  it("drains ops queued while another run was in flight", async () => {
    let release = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const batches: string[][] = [];
    vi.spyOn(syncApi, "batchSync").mockImplementation(async (ops) => {
      batches.push(ops.map((o) => o.idempotencyKey));
      if (batches.length === 1) await gate;
      return {
        synced: ops.map((_, index) => ({ index, result: { id: index } })),
        failed: [],
      };
    });

    const manager = new SyncManager();
    const first = manager.syncAll();
    await vi.waitFor(() => expect(batches).toHaveLength(1));

    mem.rows.push(op(2));
    expect((await manager.syncAll()).syncedCount).toBe(0);
    const second = manager.syncAfterCurrent();
    release();

    expect((await first).syncedCount).toBe(1);
    expect((await second).syncedCount).toBe(1);
    expect(batches).toEqual([["k-1"], ["k-2"]]);
  });
});
