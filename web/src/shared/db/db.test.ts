import Dexie from "dexie";
import { beforeEach, describe, expect, it } from "vitest";

import {
  adoptUnownedOps,
  clearUserData,
  countPendingOps,
  db,
  dropPendingOps,
  getCachedMarket,
  getPendingOps,
  isDayCached,
  listCachedMealsForDate,
  releaseOps,
  replacePendingOp,
  requeueFailedOps,
  reserveOps,
  RootDatabase,
  saveDayMealsToCache,
  saveMarketToCache,
  savePendingOp,
} from "@/shared/db/db";
import type { MealEntry } from "@/features/diary/types/diary";
import type { PendingOp } from "@/shared/types/sync";
import { useAuthStore } from "@/features/auth/stores/auth";
import { signIn } from "@/test/offline";

const DAY = "2026-05-19";
const meal: MealEntry = {
  id: 1,
  date: DAY,
  mealType: "lunch",
  foodName: "Arroz",
};
const marketOp = (key: string, payload: Record<string, unknown>) => ({
  idempotencyKey: key,
  type: "market" as const,
  payload,
});
const isItem = (id: number) => (op: PendingOp) => op.payload.backend_id === id;
const keys = (ops: PendingOp[]) => ops.map((op) => op.idempotencyKey);

beforeEach(() => signIn("a"));

describe("queue ownership", () => {
  it("never shows one account's ops to another", async () => {
    await savePendingOp(marketOp("of-a", {}));
    // The session expired: no logout cleanup ran.
    useAuthStore.getState().clearAuth();
    signIn("b");
    expect(await getPendingOps()).toEqual([]);
    expect(await countPendingOps("pending")).toBe(0);

    signIn("a");
    expect(keys(await getPendingOps("pending"))).toEqual(["of-a"]);
  });

  it("gives ops queued by an older version to the session found at startup", async () => {
    const old: PendingOp = {
      idempotencyKey: "old",
      type: "meal",
      payload: {},
      status: "pending",
      retryCount: 0,
      createdAt: new Date(),
    };
    await db.pending_ops.add(old);
    await adoptUnownedOps();
    expect(keys(await getPendingOps("pending"))).toEqual(["old"]);
  });

  it("does not hand ops with no known owner to whoever signs in next", async () => {
    useAuthStore.getState().clearAuth();
    await db.pending_ops.add({
      idempotencyKey: "old",
      type: "meal",
      payload: {},
      status: "pending",
      retryCount: 0,
      createdAt: new Date(),
    });
    await adoptUnownedOps();
    signIn("b");
    await adoptUnownedOps();
    expect(await getPendingOps()).toEqual([]);
  });
});

describe("read caches", () => {
  it("tells an empty day from one that was never downloaded", async () => {
    expect(await isDayCached("meals", DAY)).toBe(false);
    await saveDayMealsToCache(DAY, []);
    expect(await isDayCached("meals", DAY)).toBe(true);
    expect(await listCachedMealsForDate(DAY)).toEqual([]);
  });

  it("replaces the day, dropping meals deleted elsewhere", async () => {
    await saveDayMealsToCache(DAY, [meal, { ...meal, id: 2 }]);
    await saveDayMealsToCache(DAY, [{ ...meal, id: 2 }]);
    expect((await listCachedMealsForDate(DAY)).map((m) => m.id)).toEqual([2]);
  });

  it("is emptied when another account reads it", async () => {
    await saveDayMealsToCache(DAY, [meal]);
    await saveMarketToCache("market", { items: [1] });
    signIn("b");
    expect(await listCachedMealsForDate(DAY)).toEqual([]);
    expect(await isDayCached("meals", DAY)).toBe(false);
    expect(await getCachedMarket("market")).toBeUndefined();
  });

  it("clearUserData wipes the caches and the queue", async () => {
    await saveDayMealsToCache(DAY, [meal]);
    await saveMarketToCache("market", { items: [1] });
    await savePendingOp(marketOp("k", {}));
    await clearUserData();
    for (const table of db.tables) expect(await table.count()).toBe(0);
  });
});

describe("replacePendingOp", () => {
  it("swaps the waiting ops of the target, and only those", async () => {
    await savePendingOp(marketOp("old", { backend_id: 1, name: "Pan" }));
    await savePendingOp(marketOp("other", { backend_id: 2 }));
    await replacePendingOp("market", isItem(1), (replaced) =>
      marketOp("new", { ...replaced[0].payload, is_purchased: true }),
    );
    const ops = await getPendingOps("pending");
    expect(keys(ops)).toEqual(["other", "new"]);
    expect(ops[1].payload).toEqual({
      backend_id: 1,
      name: "Pan",
      is_purchased: true,
    });
  });

  it("keeps an op being sent and queues the new one after it", async () => {
    const id = await savePendingOp(marketOp("sending", { backend_id: 1 }));
    await reserveOps([id]);
    try {
      await replacePendingOp(
        "market",
        isItem(1),
        marketOp("new", { backend_id: 1 }),
      );
    } finally {
      releaseOps([id]);
    }
    expect(keys(await getPendingOps("pending"))).toEqual(["sending", "new"]);
  });

  it("drops rejected ops of the target without merging them", async () => {
    const id = await savePendingOp(marketOp("bad", { backend_id: 1 }));
    await db.pending_ops.update(id, { status: "failed" });
    let merged: PendingOp[] = [];
    await replacePendingOp("market", isItem(1), (replaced) => {
      merged = replaced;
      return marketOp("new", { backend_id: 1 });
    });
    expect(merged).toEqual([]);
    await requeueFailedOps();
    expect(keys(await getPendingOps())).toEqual(["new"]);
  });

  it("dropPendingOps removes waiting and rejected ops", async () => {
    const id = await savePendingOp(marketOp("bad", { backend_id: 1 }));
    await db.pending_ops.update(id, { status: "failed" });
    await savePendingOp(marketOp("waiting", { backend_id: 1 }));
    await savePendingOp(marketOp("other", { backend_id: 2 }));
    await dropPendingOps("market", isItem(1));
    expect(keys(await getPendingOps())).toEqual(["other"]);
  });
});

describe("schema upgrade", () => {
  it("keeps the queue saved by the previous version", async () => {
    const openConnection = db.isOpen();
    db.close();
    await Dexie.delete("root");
    const previous = new Dexie("root");
    previous.version(5).stores({
      pending_ops: "++id, idempotencyKey, status, type, [status+createdAt]",
    });
    await previous.table("pending_ops").add({
      idempotencyKey: "old-meal",
      type: "meal",
      payload: { food_name: "Arroz" },
      status: "pending",
      retryCount: 0,
      createdAt: new Date(),
    });
    previous.close();

    const upgraded = new RootDatabase();
    const rows = await upgraded.pending_ops.toArray();
    expect(rows.map((r) => r.idempotencyKey)).toEqual(["old-meal"]);
    expect(await upgraded.market_cache.count()).toBe(0);
    upgraded.close();
    if (openConnection) await db.open();
  });
});
