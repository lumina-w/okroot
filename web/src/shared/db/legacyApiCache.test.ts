import { afterEach, describe, expect, it, vi } from "vitest";
import { renderHook } from "@testing-library/react";

import { deleteLegacyApiCache } from "@/shared/db/legacyApiCache";
import { useLogoutCleanup } from "@/shared/hooks/useLogoutCleanup";

afterEach(() => vi.unstubAllGlobals());

function stubCaches() {
  const remove = vi.fn(async (_name: string) => true);
  vi.stubGlobal("caches", { delete: remove });
  return remove;
}

describe("the API cache of earlier service workers", () => {
  it("is deleted on its own, leaving the other caches", async () => {
    const remove = stubCaches();
    await deleteLegacyApiCache();
    expect(remove.mock.calls).toEqual([["api-cache"]]);
  });

  it("is deleted on logout", async () => {
    const remove = stubCaches();
    const { result } = renderHook(useLogoutCleanup);
    await result.current();
    expect(remove).toHaveBeenCalledWith("api-cache");
  });

  it("is ignored where Cache Storage is missing or blocked", async () => {
    expect("caches" in window).toBe(false);
    await expect(deleteLegacyApiCache()).resolves.toBeUndefined();
    stubCaches().mockRejectedValue(new Error("SecurityError"));
    await expect(deleteLegacyApiCache()).resolves.toBeUndefined();
  });
});
