import { describe, expect, it, beforeEach, afterEach, vi } from "vitest";
import { http, HttpResponse } from "msw";

import { syncManager } from "@/shared/sync/SyncManager";
import { configureApiAuth, API_BASE_URL } from "@/shared/api";
import { syncApi, SYNC_BATCH_MAX } from "@/shared/sync/syncApi";
import {
  clearPendingOps,
  countPendingOps,
  db,
  getPendingOps,
  savePendingOp,
} from "@/shared/db/db";
import { server } from "@/test/mocks/server";

beforeEach(async () => {
  configureApiAuth({
    getAccessToken: () => "access.tok",
    refreshAccessToken: async () => null,
    onUnauthorized: () => {},
  });
  try {
    await clearPendingOps();
  } catch {
    /* indexedDB may be unavailable */
  }
});

afterEach(() => {
  syncManager.cancelScheduledRetries();
  vi.useRealTimers();
});

describe("syncApi.batchSync", () => {
  it("POSTs operations + maps response", async () => {
    let receivedOps: { idempotency_key: string }[] = [];
    server.use(
      http.post(`${API_BASE_URL}/sync/batch/`, async ({ request }) => {
        const body = (await request.json()) as {
          operations?: { idempotency_key: string }[];
        };
        receivedOps = body.operations ?? [];
        return HttpResponse.json({
          data: {
            synced: [{ index: 0, idempotency_key: "k1", result: { id: 1 } }],
            failed: [],
          },
          message: "Sync batch processed.",
        });
      }),
    );

    const res = await syncApi.batchSync([
      {
        id: 1,
        idempotencyKey: "k1",
        type: "meal",
        endpoint: "/diary/entries/",
        payload: { x: 1 },
        status: "pending",
        retryCount: 0,
        createdAt: new Date(),
      },
    ]);
    expect(receivedOps).toHaveLength(1);
    expect(receivedOps[0].idempotency_key).toBe("k1");
    expect(res.synced).toHaveLength(1);
    expect(res.synced[0].result?.id).toBe(1);
  });

  it("throws if > SYNC_BATCH_MAX", () => {
    const tooMany = Array.from({ length: SYNC_BATCH_MAX + 1 }, (_, i) => ({
      id: i,
      idempotencyKey: `k${i}`,
      type: "meal" as const,
      payload: {},
      status: "pending" as const,
      retryCount: 0,
      createdAt: new Date(),
    }));
    expect(() => syncApi.batchSync(tooMany)).toThrow(/max 100/);
  });

  it("idempotency: same key returns original (server responsibility — mock confirms id stable)", async () => {
    let calls = 0;
    server.use(
      http.post(`${API_BASE_URL}/sync/batch/`, async () => {
        calls += 1;
        return HttpResponse.json({
          synced: [
            { index: 0, idempotency_key: "idem-dup", result: { id: 42 } },
          ],
          failed: [],
        });
      }),
    );
    const op = {
      id: 1,
      idempotencyKey: "idem-dup",
      type: "meal" as const,
      payload: {},
      status: "pending" as const,
      retryCount: 0,
      createdAt: new Date(),
    };
    const r1 = await syncApi.batchSync([op]);
    const r2 = await syncApi.batchSync([op]);
    expect(calls).toBe(2);
    expect(r1.synced[0].result?.id).toBe(42);
    expect(r2.synced[0].result?.id).toBe(42);
  });
});

describe("SyncManager", () => {
  it("drains pending ops + marks them synced", async () => {
    try {
      await db.pending_ops.put({
        id: 1,
        idempotencyKey: "op-1",
        type: "meal",
        endpoint: "/diary/entries/",
        payload: { meal_type: "lunch", food_name: "X" },
        status: "pending",
        retryCount: 0,
        createdAt: new Date(),
      });
    } catch {
      console.warn("IndexedDB not available — skipping");
      return;
    }

    const summary = await syncManager.syncAll();
    expect(summary.syncedCount).toBe(1);

    const remaining = await countPendingOps("pending");
    expect(remaining).toBe(0);

    const synced = await getPendingOps("synced");
    expect(synced).toHaveLength(1);
    expect(synced[0].resultId).toBe(9000);
  });

  it("per-op failure does not abort batch (FIFO continues)", async () => {
    try {
      await db.pending_ops.bulkPut([
        {
          id: 1,
          idempotencyKey: "force-fail",
          type: "meal",
          payload: {},
          status: "pending",
          retryCount: 0,
          createdAt: new Date(),
        },
        {
          id: 2,
          idempotencyKey: "ok-1",
          type: "meal",
          payload: {},
          status: "pending",
          retryCount: 0,
          createdAt: new Date(Date.now() + 1),
        },
      ]);
    } catch {
      return;
    }

    const summary = await syncManager.syncAll();
    expect(summary.syncedCount).toBe(1);
    expect(summary.retryScheduledCount + summary.failedCount).toBe(1);
  });

  it("whole-batch network failure schedules retry per op", async () => {
    server.use(
      http.post(`${API_BASE_URL}/sync/batch/`, () =>
        HttpResponse.json({ detail: "server down" }, { status: 500 }),
      ),
    );
    try {
      await savePendingOp({
        idempotencyKey: "op-fail",
        type: "meal",
        payload: {},
      });
    } catch {
      return;
    }
    const summary = await syncManager.syncAll();
    expect(summary.retryScheduledCount).toBe(1);
    expect(summary.syncedCount).toBe(0);

    const pending = await getPendingOps("pending");
    expect(pending[0].retryCount).toBe(1);
  });

  it("chunks pending ops into SYNC_BATCH_MAX-sized batches", async () => {
    let batches = 0;
    server.use(
      http.post(`${API_BASE_URL}/sync/batch/`, async ({ request }) => {
        batches += 1;
        const body = (await request.json()) as {
          operations: { idempotency_key: string }[];
        };
        return HttpResponse.json({
          synced: body.operations.map((op, i) => ({
            index: i,
            idempotency_key: op.idempotency_key,
            result: { id: 1000 + i },
          })),
          failed: [],
        });
      }),
    );
    try {
      await db.pending_ops.bulkPut(
        Array.from({ length: 150 }, (_, i) => ({
          id: i + 1,
          idempotencyKey: `k-${i}`,
          type: "meal" as const,
          payload: {},
          status: "pending" as const,
          retryCount: 0,
          createdAt: new Date(Date.now() + i),
        })),
      );
    } catch {
      return;
    }

    const summary = await syncManager.syncAll();
    expect(batches).toBe(2);
    expect(summary.syncedCount).toBe(150);
  });

  it("exits early if already running", async () => {
    let calls = 0;
    server.use(
      http.post(`${API_BASE_URL}/sync/batch/`, async () => {
        calls += 1;
        await new Promise((r) => setTimeout(r, 50));
        return HttpResponse.json({ synced: [], failed: [] });
      }),
    );
    try {
      await savePendingOp({ idempotencyKey: "a", type: "meal", payload: {} });
    } catch {
      return;
    }
    const [a, b] = await Promise.all([
      syncManager.syncAll(),
      syncManager.syncAll(),
    ]);
    expect(a.syncedCount + b.syncedCount).toBe(0);
    expect(calls).toBe(1);
  });
});
