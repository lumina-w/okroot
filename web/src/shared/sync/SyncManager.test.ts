import { describe, expect, it, beforeEach, afterEach, vi } from "vitest";
import { http, HttpResponse } from "msw";

import { SyncManager, syncManager } from "@/shared/sync/SyncManager";
import { configureApiAuth, API_BASE_URL } from "@/shared/api";
import { syncApi, SYNC_BATCH_MAX } from "@/shared/sync/syncApi";
import {
  countPendingOps,
  db,
  listCachedMealsForDate,
  getPendingOps,
  savePendingOp,
} from "@/shared/db/db";
import { useAuthStore } from "@/features/auth/stores/auth";
import type { PendingOp } from "@/shared/types/sync";
import { server } from "@/test/mocks/server";
import { dropConnection, signIn } from "@/test/offline";

const BATCH_URL = `${API_BASE_URL}/sync/batch/`;

interface SentOp {
  idempotency_key: string;
  payload: Record<string, unknown>;
}

/** Answers every batch and records the keys it carried. */
function recordBatches(
  reply: (ops: SentOp[]) => Response | Promise<Response> = accept,
): string[][] {
  const batches: string[][] = [];
  server.use(
    http.post(BATCH_URL, async ({ request }) => {
      const { operations } = (await request.json()) as {
        operations: SentOp[];
      };
      batches.push(operations.map((op) => op.idempotency_key));
      return reply(operations);
    }),
  );
  return batches;
}

function accept(ops: SentOp[]): Response {
  return HttpResponse.json({
    data: {
      synced: ops.map((op, index) => ({
        index,
        idempotency_key: op.idempotency_key,
        result: { id: 1000 + index },
      })),
      failed: [],
    },
  });
}

const reject = (ops: SentOp[]): Response =>
  HttpResponse.json({
    data: {
      synced: [],
      failed: ops.map((_, index) => ({ index, error: "bad" })),
    },
  });

const queue = (key: string, payload: Record<string, unknown> = {}) =>
  savePendingOp({ idempotencyKey: key, type: "meal", payload });

const keysOf = async (status: PendingOp["status"]) =>
  (await getPendingOps(status)).map((op) => op.idempotencyKey);

beforeEach(() => {
  configureApiAuth({
    getAccessToken: () => "access.tok",
    refreshAccessToken: async () => null,
    onUnauthorized: () => {},
  });
  signIn("a");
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
    recordBatches();
    await queue("op-1", { meal_type: "lunch", food_name: "X" });

    const summary = await syncManager.syncAll();
    expect(summary.syncedCount).toBe(1);
    expect(await countPendingOps("pending")).toBe(0);

    const synced = await getPendingOps("synced");
    expect(synced).toHaveLength(1);
    expect(synced[0].resultId).toBe(1000);
  });

  it("per-op failure does not abort batch (FIFO continues)", async () => {
    recordBatches(() =>
      HttpResponse.json({
        data: {
          synced: [{ index: 1, result: { id: 2 } }],
          failed: [{ index: 0, error: "bad" }],
        },
      }),
    );
    await queue("force-fail");
    await queue("ok-1");

    const summary = await syncManager.syncAll();
    expect(summary.syncedCount).toBe(1);
    expect(summary.retryScheduledCount).toBe(1);
    expect((await getPendingOps("pending"))[0]).toMatchObject({
      idempotencyKey: "force-fail",
      retryCount: 1,
      error: "bad",
    });
  });

  it("sends ops saved without an `op`, as earlier versions did", async () => {
    let payload: unknown;
    recordBatches((ops) => {
      payload = ops[0].payload;
      return accept(ops);
    });
    await queue("old", { food_name: "X", date: "2026-05-19" });
    expect((await syncManager.syncAll()).syncedCount).toBe(1);
    expect(payload).toEqual({ food_name: "X", date: "2026-05-19" });
  });

  it("chunks pending ops into SYNC_BATCH_MAX-sized batches", async () => {
    const batches = recordBatches();
    for (let i = 0; i < 150; i += 1) await queue(`k-${i}`);

    const summary = await syncManager.syncAll();
    expect(batches.map((b) => b.length)).toEqual([SYNC_BATCH_MAX, 50]);
    expect(summary.syncedCount).toBe(150);
  });

  it("exits early if already running", async () => {
    const batches = recordBatches(async (ops) => {
      await new Promise((r) => setTimeout(r, 50));
      return accept(ops);
    });
    await queue("a");
    const [a, b] = await Promise.all([
      syncManager.syncAll(),
      syncManager.syncAll(),
    ]);
    expect([a.syncedCount, b.syncedCount]).toEqual([1, 0]);
    expect(batches).toHaveLength(1);
  });

  it("syncAfterCurrent drains ops queued while another run was in flight", async () => {
    let release = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const batches = recordBatches(async (ops) => {
      await gate;
      return accept(ops);
    });
    await queue("k-1");
    const first = syncManager.syncAll();
    await vi.waitFor(() => expect(batches).toHaveLength(1));
    await queue("k-2");
    const second = syncManager.syncAfterCurrent();
    release();

    expect((await first).syncedCount).toBe(1);
    expect((await second).syncedCount).toBe(1);
    expect(batches).toEqual([["k-1"], ["k-2"]]);
  });

  it.each([
    ["the network drops", dropConnection],
    [
      "the server is down",
      () => {
        server.use(
          http.post(BATCH_URL, () => new HttpResponse(null, { status: 503 })),
        );
      },
    ],
  ])("never gives up on an op because %s", async (_, breakSync) => {
    breakSync();
    await queue("op");
    for (let i = 0; i < 5; i += 1) await syncManager.syncAll();
    expect(await keysOf("pending")).toEqual(["op"]);

    recordBatches();
    expect((await syncManager.syncAll()).syncedCount).toBe(1);
  });

  it("stops after 3 rejections, and retries only when asked", async () => {
    const batches = recordBatches(reject);
    await queue("bad");
    for (let i = 0; i < 5; i += 1) await syncManager.syncAll();
    expect(batches).toHaveLength(3);
    expect(await keysOf("failed")).toEqual(["bad"]);

    recordBatches();
    expect((await syncManager.retryFailed()).syncedCount).toBe(1);
    expect(await keysOf("failed")).toEqual([]);
  });

  it("discardFailed forgets the rejected ops only", async () => {
    const id = await queue("bad");
    await db.pending_ops.update(id, { status: "failed" });
    await queue("good");
    await syncManager.discardFailed();
    expect(await getPendingOps()).toHaveLength(1);
  });

  it("isolates the op that makes the server refuse the whole batch", async () => {
    recordBatches((ops) =>
      ops.some((op) => op.idempotency_key === "malformed")
        ? HttpResponse.json({ error: "Invalid data" }, { status: 400 })
        : accept(ops),
    );
    for (const key of ["a", "b", "malformed", "c", "d"]) await queue(key);

    const summary = await syncManager.syncAll();
    expect(summary).toMatchObject({ syncedCount: 4, failedCount: 1 });
    expect(await keysOf("failed")).toEqual(["malformed"]);
    expect(await keysOf("pending")).toEqual([]);
  });

  it("sends nothing without a session, nor another account's ops", async () => {
    const batches = recordBatches();
    await queue("of-a");
    useAuthStore.getState().clearAuth();
    await syncManager.syncAll();
    signIn("b");
    await syncManager.syncAll();
    expect(batches).toEqual([]);

    signIn("a");
    await syncManager.syncAll();
    expect(batches).toEqual([["of-a"]]);
  });

  it("stops when the account changes between two batches", async () => {
    const batches = recordBatches((ops) => {
      signIn("b");
      return accept(ops);
    });
    for (let i = 0; i <= SYNC_BATCH_MAX; i += 1) await queue(`k-${i}`);
    await syncManager.syncAll();
    expect(batches).toHaveLength(1);

    signIn("a");
    expect(await keysOf("pending")).toEqual([`k-${SYNC_BATCH_MAX}`]);
  });

  it("caches what was synced, and accepts a replay of a deleted row", async () => {
    const date = "2026-05-19";
    recordBatches((ops) =>
      HttpResponse.json({
        data: {
          synced: ops.map((op, index) => ({
            index,
            result:
              op.idempotency_key === "gone"
                ? { deleted: true, id: null }
                : { id: 5, date, meal_type: "lunch", food_name: "Arroz" },
          })),
          failed: [],
        },
      }),
    );
    await queue("gone");
    await queue("kept");
    expect((await new SyncManager().syncAll()).syncedCount).toBe(2);
    expect((await listCachedMealsForDate(date)).map((m) => m.foodName)).toEqual(
      ["Arroz"],
    );
  });
});
