import { describe, expect, it, beforeEach, afterEach, vi } from "vitest";
import { renderHook, act, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { http, HttpResponse } from "msw";
import type { PropsWithChildren } from "react";

import { useSubscription } from "@/features/payments/hooks/useSubscription";
import { initAuthBridge } from "@/shared/api";
import { useAuthStore } from "@/features/auth/stores/auth";
import { useSubscriptionStore } from "@/features/payments/stores/subscription";
import { mapUserProfileToUser } from "@/features/auth/mappers/userMapper";
import { server } from "@/test/mocks/server";
import { API_BASE_URL } from "@/shared/api";
import { fakeProfile } from "@/test/mocks/handlers";

initAuthBridge();

function wrapper() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return ({ children }: PropsWithChildren) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
}

describe("useSubscription", () => {
  beforeEach(() => {
    localStorage.clear();
    useAuthStore.getState().clearAuth();
    useSubscriptionStore.getState().reset();
    useAuthStore.getState().setSession({
      access: "access.tok",
      refresh: "refresh.tok",
      user: mapUserProfileToUser(fakeProfile),
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("loads the current plan (free by default)", async () => {
    const { result } = renderHook(() => useSubscription(), {
      wrapper: wrapper(),
    });

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.plan).toBe("free");
    expect(result.current.isPro).toBe(false);
    expect(result.current.scanLimit).toBe(30);
    expect(result.current.scansUsed).toBe(3);
    expect(result.current.scansRemaining).toBe(27);
  });

  it("reports Pro + unlimited scans when backend says pro", async () => {
    server.use(
      http.get(`${API_BASE_URL}/payments/subscription/`, () =>
        HttpResponse.json({
          data: {
            plan: "pro",
            status: "active",
            is_pro: true,
            current_period_end: "2026-12-31T00:00:00Z",
            period_end: "2026-12-31T00:00:00Z",
            scans_used: 5,
            scans_limit: null,
            scans_remaining: null,
            period: "monthly",
            resets_at: null,
          },
          message: "ok",
        }),
      ),
    );

    const { result } = renderHook(() => useSubscription(), {
      wrapper: wrapper(),
    });

    await waitFor(() => expect(result.current.isPro).toBe(true));
    expect(result.current.plan).toBe("pro");
    expect(result.current.scanLimit).toBe(Infinity);
    expect(result.current.period_end).toBe("2026-12-31T00:00:00Z");
    // user.isPro mirrored
    await waitFor(() => expect(useAuthStore.getState().user?.isPro).toBe(true));
  });

  it("checkout(stripe) redirects to the hosted checkout URL", async () => {
    const assign = vi
      .spyOn(window.location, "assign")
      .mockImplementation(() => {});
    const { result } = renderHook(() => useSubscription(), {
      wrapper: wrapper(),
    });

    await act(async () => {
      await result.current.checkout("stripe");
    });

    expect(assign).toHaveBeenCalledWith("https://stripe.example/cs_test_123");
  });
});
