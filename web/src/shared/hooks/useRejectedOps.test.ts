import { act, renderHook, waitFor } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { mapUserProfileToUser } from "@/features/auth/mappers/userMapper";
import { useAuthStore } from "@/features/auth/stores/auth";
import { API_BASE_URL } from "@/shared/api";
import { generateIdempotencyKey, savePendingOp } from "@/shared/db/db";
import { useRejectedOps } from "@/shared/hooks/useRejectedOps";
import { syncManager } from "@/shared/sync/SyncManager";
import type { SyncOpType } from "@/shared/types/sync";
import { fakeProfile } from "@/test/mocks/handlers";
import { server } from "@/test/mocks/server";

const queue = (type: SyncOpType, id: number, accountId?: string) =>
  savePendingOp({
    type,
    accountId,
    idempotencyKey: generateIdempotencyKey(),
    payload: { id },
    // One attempt left: the next rejection is final.
    retryCount: 2,
  });

describe("useRejectedOps", () => {
  beforeEach(() => {
    useAuthStore.getState().setSession({
      access: "access.tok",
      refresh: "refresh.tok",
      user: mapUserProfileToUser(fakeProfile),
    });
    server.use(
      http.post(`${API_BASE_URL}/sync/batch/`, async ({ request }) => {
        const { operations } = (await request.json()) as {
          operations: unknown[];
        };
        return HttpResponse.json({
          data: {
            synced: [],
            failed: operations.map((_, index) => ({ index, error: "No" })),
          },
        });
      }),
    );
  });
  afterEach(() => syncManager.cancelScheduledRetries());

  it("reports each rejection of its type and target once", async () => {
    await queue("market", 0);
    await syncManager.syncAfterCurrent();

    const { result } = renderHook(() =>
      useRejectedOps("market", (op) => op.payload.id !== 3),
    );
    await queue("market", 1);
    await queue("market", 3);
    await queue("favorite", 2);
    await act(() => syncManager.syncAfterCurrent());
    await waitFor(() =>
      expect(result.current.rejected.map((op) => op.payload.id)).toEqual([1]),
    );

    act(() => result.current.dismiss());
    await act(() => syncManager.syncAfterCurrent());
    expect(result.current.rejected).toEqual([]);
  });

  it("ignores another account's ops", async () => {
    const { result } = renderHook(() => useRejectedOps("market"));
    await queue("market", 1, "someone-else");
    await queue("market", 2);
    await act(() => syncManager.syncAfterCurrent());
    await waitFor(() =>
      expect(result.current.rejected.map((op) => op.payload.id)).toEqual([2]),
    );
  });
});
