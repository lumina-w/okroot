import { beforeEach, describe, expect, it } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { http, HttpResponse } from "msw";

import { useAuthStore } from "@/features/auth/stores/auth";
import { API_BASE_URL } from "@/shared/api";
import { db, getPendingOps, savePendingOp } from "@/shared/db/db";
import { useLogoutCleanup } from "@/shared/hooks/useLogoutCleanup";
import { createQueryClient } from "@/shared/sync/queryClient";
import { syncManager } from "@/shared/sync/SyncManager";
import { syncService } from "@/shared/sync/syncService";
import { useSyncReconciliation } from "@/shared/sync/useSyncReconciliation";
import { server } from "@/test/mocks/server";
import { appWrapper, signIn } from "@/test/offline";

const KEYS = [
  ["diary", "week"],
  ["health", "week"],
  ["insights", "weekly", null],
  ["market"],
  ["shopping", "other"],
  ["recipes", {}],
  ["recipe", 1],
  ["scans", "history"],
  ["scans", "avoid", { verdict: "all", search: "" }],
  ["subscription"],
];

function setup() {
  const client = createQueryClient();
  for (const key of KEYS) client.setQueryData(key, "old");
  renderHook(useSyncReconciliation, { wrapper: appWrapper(client) });
  return client;
}

const answer = (data: unknown) =>
  server.use(
    http.post(`${API_BASE_URL}/sync/batch/`, () => HttpResponse.json({ data })),
  );

beforeEach(() => signIn("a"));

describe("useSyncReconciliation", () => {
  it.each([
    ["synced", 0, { synced: [{ index: 0, result: { id: 1 } }], failed: [] }],
    ["rejected", 2, { synced: [], failed: [{ index: 0, error: "bad" }] }],
  ])("refetches everything once an op is %s", async (_, retryCount, data) => {
    answer(data);
    const client = setup();
    client.setQueryData(["diary", "day", "2026-05-19"], "temporary rows");
    await savePendingOp({
      idempotencyKey: "k",
      type: "meal",
      payload: {},
      retryCount,
    });
    await act(() => syncManager.syncAll());
    for (const key of KEYS)
      expect(client.getQueryState(key)?.isInvalidated).toBe(true);
    expect(client.getQueryData(["diary", "day", "2026-05-19"])).toBeUndefined();
  });

  it("forgets one account's data when another signs in", () => {
    const client = setup();
    act(() => useAuthStore.getState().clearAuth());
    act(() => signIn("a"));
    expect(client.getQueryData(["market"])).toBe("old");
    act(() => useAuthStore.getState().clearAuth());
    act(() => signIn("b"));
    expect(client.getQueryData(["market"])).toBeUndefined();
  });
});

describe("the queue and the session", () => {
  it("logging out deletes the queue", async () => {
    await savePendingOp({ idempotencyKey: "k", type: "meal", payload: {} });
    const { result } = renderHook(useLogoutCleanup);
    act(() => useAuthStore.getState().clearAuth());
    await act(() => result.current());
    expect(await db.pending_ops.count()).toBe(0);
  });

  it("sends the queue of the previous app version at startup", async () => {
    answer({ synced: [{ index: 0, result: { id: 1 } }], failed: [] });
    await db.pending_ops.add({
      idempotencyKey: "old",
      type: "meal",
      payload: { food_name: "Arroz" },
      status: "pending",
      retryCount: 0,
      createdAt: new Date(),
    });
    syncService.start();
    try {
      await expect
        .poll(async () => (await getPendingOps("synced")).length)
        .toBe(1);
    } finally {
      syncService.stop();
    }
  });
});
