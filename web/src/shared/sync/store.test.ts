import { describe, expect, it, beforeEach } from "vitest";

import { useSyncStatusStore, syncStatusActions } from "@/shared/sync/store";

beforeEach(() => {
  useSyncStatusStore.getState().reset();
});

describe("sync status store", () => {
  it("starts idle/empty", () => {
    const s = useSyncStatusStore.getState();
    expect(s.syncing).toBe(false);
    expect(s.pending_count).toBe(0);
    expect(s.failed_count).toBe(0);
    expect(s.last_synced).toBeNull();
    expect(s.error).toBeNull();
  });

  it("syncStatusActions update the store without React", () => {
    syncStatusActions.setSyncing(true);
    expect(useSyncStatusStore.getState().syncing).toBe(true);

    syncStatusActions.setCounts(3, 1);
    expect(useSyncStatusStore.getState().pending_count).toBe(3);
    expect(useSyncStatusStore.getState().failed_count).toBe(1);

    const at = new Date("2026-05-21T12:00:00Z");
    syncStatusActions.markSynced(at);
    expect(useSyncStatusStore.getState().last_synced).toBe(at);

    syncStatusActions.setError("boom");
    expect(useSyncStatusStore.getState().error).toBe("boom");
  });

  it("reset returns to the initial state", () => {
    syncStatusActions.setSyncing(true);
    syncStatusActions.setCounts(5, 2);
    syncStatusActions.setError("x");
    syncStatusActions.reset();

    const s = useSyncStatusStore.getState();
    expect(s.syncing).toBe(false);
    expect(s.pending_count).toBe(0);
    expect(s.failed_count).toBe(0);
    expect(s.error).toBeNull();
  });
});
