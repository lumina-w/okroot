import { describe, expect, it, vi } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";

import { authApi } from "@/features/auth/api/authApi";
import { useAuthStore } from "@/features/auth/stores/auth";
import { useTokenRefresh } from "@/shared/sync/useTokenRefresh";
import { signIn } from "@/test/offline";

/** Already expired, so the refresh is due at once. */
const EXPIRED = `h.${btoa(JSON.stringify({ exp: 1, user_id: 1 }))}.s`;

function refreshFailsWith(error: unknown) {
  signIn();
  useAuthStore.getState().setTokens(EXPIRED, "refresh.tok");
  const refresh = vi.spyOn(authApi, "refresh").mockRejectedValue(error);
  renderHook(useTokenRefresh);
  return waitFor(() => expect(refresh).toHaveBeenCalled());
}

describe("useTokenRefresh", () => {
  it("keeps the session when the network fails", async () => {
    await refreshFailsWith({ status: 0, code: "network_error", message: "" });
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(useAuthStore.getState().refresh).toBe("refresh.tok");
  });

  it("ends it when the server refuses the token", async () => {
    await refreshFailsWith({ status: 401, code: "unauthorized", message: "" });
    await waitFor(() => expect(useAuthStore.getState().access).toBeNull());
  });
});
