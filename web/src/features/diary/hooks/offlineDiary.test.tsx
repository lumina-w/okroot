import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { http, HttpResponse } from "msw";

import { useDiary } from "@/features/diary/hooks/useDiary";
import { useHealthLog } from "@/features/diary/hooks/useHealthLog";
import type { DailyHealthLog } from "@/features/diary/types/diary";
import { API_BASE_URL } from "@/shared/api";
import { db, getPendingOps } from "@/shared/db/db";
import { syncManager } from "@/shared/sync/SyncManager";
import { useSyncReconciliation } from "@/shared/sync/useSyncReconciliation";
import { server } from "@/test/mocks/server";
import {
  appWrapper,
  dropConnection,
  goOffline,
  goOnline,
  signIn,
} from "@/test/offline";

const DAY = "2026-05-19";
const ENTRIES = `${API_BASE_URL}/diary/entries/`;

type Row = Record<string, unknown>;

/** A small server: rows, and the sync operations the contract defines. */
let rows: Row[];
let healthRow: Row | null;
let nextId: number;
let sent: { type: string; idempotency_key: string; payload: Row }[];
let rejectSync: boolean;

const createRow = (body: Row, key: unknown): Row => {
  const known = rows.find((r) => r.idempotency_key === key);
  if (known) return known;
  const row = { ...body, id: nextId++, date: body.date, idempotency_key: key };
  rows.push(row);
  return row;
};

function applyMeal(key: string, { op, ...payload }: Row): Row | null {
  if (op === undefined || op === "create") return createRow(payload, key);
  const row = rows.find(
    (r) =>
      r.id === payload.backend_id ||
      r.idempotency_key === payload.entry_idempotency_key,
  );
  if (op === "delete") {
    rows = rows.filter((r) => r !== row);
    return { deleted: true, id: row?.id ?? null };
  }
  if (!row) return null;
  const { backend_id: _id, entry_idempotency_key: _key, ...fields } = payload;
  return Object.assign(row, fields);
}

function startServer(): void {
  server.use(
    http.get(`${API_BASE_URL}/diary/day/`, () =>
      HttpResponse.json({
        data: {
          id: 1,
          date: DAY,
          entries: rows,
          total_calories: rows.reduce(
            (t, r) => t + Number(r.estimated_calories ?? 0),
            0,
          ),
          total_protein: "0.0",
          total_carbs: "0.0",
          total_fat: "0.0",
          total_fiber: "0.0",
        },
      }),
    ),
    http.post(ENTRIES, async ({ request }) => {
      const { idempotency_key, ...body } = (await request.json()) as Row;
      return HttpResponse.json({ data: createRow(body, idempotency_key) });
    }),
    http.get(`${API_BASE_URL}/diary/health/`, () =>
      healthRow
        ? HttpResponse.json({ data: healthRow })
        : HttpResponse.json({ error: "Not found" }, { status: 404 }),
    ),
    http.post(`${API_BASE_URL}/sync/batch/`, async ({ request }) => {
      const { operations } = (await request.json()) as {
        operations: typeof sent;
      };
      sent.push(...operations);
      const synced: Row[] = [];
      const failed: Row[] = [];
      operations.forEach((op, index) => {
        let result: Row | null = null;
        if (rejectSync) result = null;
        else if (op.type === "health")
          result = healthRow = {
            id: 7,
            created_at: "",
            updated_at: "",
            ...healthRow,
            ...op.payload,
          };
        else result = applyMeal(op.idempotency_key, op.payload);
        if (result) synced.push({ index, result });
        else failed.push({ index, error: "rejected" });
      });
      return HttpResponse.json({ data: { synced, failed } });
    }),
  );
}

function reconnect(): void {
  // In this order: going online refetches at once.
  server.resetHandlers();
  startServer();
  window.dispatchEvent(new Event("online"));
}

function renderDiary() {
  const view = renderHook(
    () => {
      useSyncReconciliation();
      return useDiary(DAY);
    },
    { wrapper: appWrapper() },
  );
  return view.result;
}

type Diary = ReturnType<typeof renderDiary>;

const names = (diary: Diary) => diary.current.entries.map((e) => e.foodName);
const loaded = (diary: Diary) =>
  waitFor(() => expect(diary.current.dayLog).toBeDefined());
const banana = {
  mealType: "snack" as const,
  foodName: "Banano",
  estimatedCalories: 90,
};
const payloads = async () =>
  (await getPendingOps("pending")).map((op) => op.payload);
const drain = () => act(() => syncManager.syncAfterCurrent());

beforeEach(() => {
  rows = [
    {
      id: 101,
      date: DAY,
      meal_type: "lunch",
      food_name: "Arroz",
      estimated_calories: 120,
      idempotency_key: null,
    },
  ];
  healthRow = null;
  nextId = 500;
  sent = [];
  rejectSync = false;
  signIn();
  startServer();
});

afterEach(() => {
  syncManager.cancelScheduledRetries();
  goOnline();
});

describe("reading the diary offline", () => {
  it("shows the last downloaded day", async () => {
    await loaded(renderDiary());
    goOffline();
    const reopened = renderDiary();
    await loaded(reopened);
    expect(names(reopened)).toEqual(["Arroz"]);
    expect(reopened.current.totals.calories).toBe(120);
    expect(reopened.current.dayLog?.incomplete).toBeUndefined();
  });

  it("says so when the day was never downloaded", async () => {
    goOffline();
    const diary = renderDiary();
    await loaded(diary);
    expect(diary.current.dayLog?.incomplete).toBe(true);

    act(reconnect);
    await waitFor(() => expect(names(diary)).toEqual(["Arroz"]));
    expect(diary.current.dayLog?.incomplete).toBeUndefined();
  });

  it("shows nothing saved by another account", async () => {
    await loaded(renderDiary());
    goOffline();
    signIn("someone-else");
    const diary = renderDiary();
    await loaded(diary);
    expect(names(diary)).toEqual([]);
    expect(diary.current.dayLog?.incomplete).toBe(true);
  });
});

describe("changing meals offline", () => {
  it("adds, edits and syncs a meal, replacing its temporary row", async () => {
    const diary = renderDiary();
    await loaded(diary);
    act(goOffline);

    await act(() => diary.current.addMeal(banana));
    expect(names(diary)).toEqual(["Arroz", "Banano"]);
    expect(diary.current.totals.calories).toBe(210);
    const temporary = diary.current.entries[1];
    expect(temporary.id).toBeLessThan(0);

    await act(() =>
      diary.current.updateMeal(temporary.id, { foodName: "Banano maduro" }),
    );
    expect(names(diary)).toEqual(["Arroz", "Banano maduro"]);
    expect(await payloads()).toEqual([
      expect.objectContaining({ op: "create", food_name: "Banano" }),
      {
        op: "update",
        entry_idempotency_key: temporary.idempotencyKey,
        food_name: "Banano maduro",
      },
    ]);

    act(reconnect);
    await drain();
    await waitFor(() => expect(diary.current.entries[1]?.id).toBe(500));
    expect(names(diary)).toEqual(["Arroz", "Banano maduro"]);
    expect(await getPendingOps("pending")).toEqual([]);
    expect(await db.meals.where("id").below(0).count()).toBe(0);
    expect(new Set(sent.map((op) => op.idempotency_key)).size).toBe(2);
  });

  it("deletes a meal that was never sent, without leaving a ghost", async () => {
    const diary = renderDiary();
    await loaded(diary);
    act(goOffline);
    await act(() => diary.current.addMeal(banana));
    const { id, idempotencyKey } = diary.current.entries[1];
    await act(() => diary.current.deleteMeal(id));
    expect(names(diary)).toEqual(["Arroz"]);
    expect(await payloads()).toEqual([
      { op: "delete", entry_idempotency_key: idempotencyKey },
    ]);

    act(reconnect);
    await drain();
    expect(rows.map((r) => r.food_name)).toEqual(["Arroz"]);
  });

  it("edits and deletes a meal the server already has", async () => {
    const diary = renderDiary();
    await loaded(diary);
    act(goOffline);
    await act(() => diary.current.updateMeal(101, { estimatedCalories: 200 }));
    await act(() => diary.current.updateMeal(101, { foodName: "Arroz rojo" }));
    expect(names(diary)).toEqual(["Arroz rojo"]);
    expect(diary.current.totals.calories).toBe(200);
    expect(await payloads()).toEqual([
      {
        op: "update",
        backend_id: 101,
        estimated_calories: 200,
        food_name: "Arroz rojo",
      },
    ]);

    await act(() => diary.current.deleteMeal(101));
    expect(names(diary)).toEqual([]);
    expect(await payloads()).toEqual([{ op: "delete", backend_id: 101 }]);
    act(reconnect);
    await drain();
    expect(rows).toEqual([]);
  });

  it("does not let an older queued edit overwrite a newer one", async () => {
    const diary = renderDiary();
    await loaded(diary);
    act(goOffline);
    await act(() => diary.current.updateMeal(101, { estimatedCalories: 200 }));
    act(reconnect);
    // Online again, but the first edit is still waiting.
    await act(() => diary.current.updateMeal(101, { estimatedCalories: 300 }));
    await drain();
    expect(rows[0].estimated_calories).toBe(300);
  });

  it("puts the server value back when it rejects the change", async () => {
    const diary = renderDiary();
    await loaded(diary);
    act(goOffline);
    await act(() => diary.current.updateMeal(101, { foodName: "Otro" }));
    act(reconnect);
    rejectSync = true;
    for (let i = 0; i < 3; i += 1) await drain();
    await waitFor(() => expect(names(diary)).toEqual(["Arroz"]));
    expect(await getPendingOps("failed")).toHaveLength(1);

    // A newer edit makes the rejected one obsolete.
    rejectSync = false;
    act(goOffline);
    await act(() => diary.current.updateMeal(101, { foodName: "Nuevo" }));
    expect(await getPendingOps("failed")).toEqual([]);
  });
});

describe("a connection lost mid-request", () => {
  it("saves the meal once, even when the server had stored it", async () => {
    const diary = renderDiary();
    await loaded(diary);
    dropConnection();
    server.use(
      http.post(ENTRIES, async ({ request }) => {
        const { idempotency_key, ...body } = (await request.json()) as Row;
        createRow(body, idempotency_key);
        return HttpResponse.error();
      }),
    );
    await act(() => diary.current.addMeal(banana));
    expect(diary.current.error).toBeNull();
    expect(names(diary)).toEqual(["Arroz", "Banano"]);

    server.resetHandlers();
    startServer();
    // The refetch brings the stored row: it must not show next to the queued one.
    await act(async () => {
      await diary.current.dayQuery.refetch();
    });
    expect(names(diary)).toEqual(["Arroz", "Banano"]);
    await drain();
    expect(rows.map((r) => r.food_name)).toEqual(["Arroz", "Banano"]);
  });

  it("still reports an answer from the server as an error", async () => {
    const diary = renderDiary();
    await loaded(diary);
    server.use(
      http.post(ENTRIES, () =>
        HttpResponse.json({ error: "Invalid" }, { status: 400 }),
      ),
    );
    await act(async () => {
      await expect(diary.current.addMeal(banana)).rejects.toMatchObject({
        status: 400,
      });
    });
    expect(await getPendingOps()).toEqual([]);
  });
});

describe("the health log offline", () => {
  const renderHealth = () =>
    renderHook(() => useHealthLog(DAY), { wrapper: appWrapper() }).result;

  it("does not pass off an unknown day as an empty one", async () => {
    goOffline();
    const health = renderHealth();
    await waitFor(() =>
      expect(health.current.logQuery.fetchStatus).not.toBe("fetching"),
    );
    expect(health.current.log).toBeUndefined();
  });

  it("knows that a downloaded day has no log", async () => {
    const online = renderHealth();
    await waitFor(() => expect(online.current.log).toBeNull());
    goOffline();
    const offline = renderHealth();
    await waitFor(() => expect(offline.current.log).toBeNull());
  });

  it("queues only what changed and keeps the rest", async () => {
    healthRow = {
      id: 7,
      date: DAY,
      skin_status: "mild",
      glucose_mg_dl: "95.0",
      energy_level: 4,
      notes: "Dolor",
      created_at: "",
      updated_at: "",
    };
    const health = renderHealth();
    await waitFor(() => expect(health.current.log).toBeTruthy());
    act(goOffline);

    let saved: DailyHealthLog | undefined;
    await act(async () => {
      saved = await health.current.save({ energyLevel: 2 });
    });
    await act(() => health.current.save({ glucoseMgDl: null }));
    expect(saved).toMatchObject({ energyLevel: 2, skinStatus: "mild" });
    expect(await payloads()).toEqual([
      { date: DAY, energy_level: 2, glucose_mg_dl: null },
    ]);

    // Reopened offline, the queued values are still there.
    const reopened = renderHealth();
    await waitFor(() =>
      expect(reopened.current.log).toMatchObject({
        energyLevel: 2,
        glucoseMgDl: null,
        notes: "Dolor",
      }),
    );

    act(reconnect);
    await drain();
    expect(healthRow).toMatchObject({ energy_level: 2, notes: "Dolor" });
  });
});
