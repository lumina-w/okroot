import { describe, expect, it, beforeEach, afterEach, vi } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { http, HttpResponse } from "msw";
import type { PropsWithChildren } from "react";

import { useScanQuota } from "@/shared/hooks/useScanQuota";
import { FREE_MONTHLY_SCAN_LIMIT } from "@/features/payments/hooks/useSubscription";
import { initAuthBridge, API_BASE_URL } from "@/shared/api";
import { useAuthStore } from "@/features/auth/stores/auth";
import { useSubscriptionStore } from "@/features/payments/stores/subscription";
import { mapUserProfileToUser } from "@/features/auth/mappers/userMapper";
import { server } from "@/test/mocks/server";
import { fakeProfile } from "@/test/mocks/handlers";
import type { UserProfile } from "@/features/auth/types/auth";

initAuthBridge();

function wrapper() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return ({ children }: PropsWithChildren) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
}

/** Logs the store in from a fake /auth/me/ response, like a real login/refresh. */
function loginWithProfile(profile: UserProfile) {
  useAuthStore.getState().setSession({
    access: "access.tok",
    refresh: "refresh.tok",
    user: mapUserProfileToUser(profile),
  });
}

describe("useScanQuota", () => {
  beforeEach(() => {
    localStorage.clear();
    useAuthStore.getState().clearAuth();
    useSubscriptionStore.getState().reset();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("reads scanLimit from the user's free_monthly_scan_limit (/auth/me/), not a hardcoded literal", async () => {
    loginWithProfile({ ...fakeProfile, free_monthly_scan_limit: 45 });

    const { result } = renderHook(() => useScanQuota(), {
      wrapper: wrapper(),
    });

    await waitFor(() => expect(result.current.scanLimit).toBe(45));
  });

  it("falls back to FREE_MONTHLY_SCAN_LIMIT when the field is missing on a stale cached user", async () => {
    const staleProfile = { ...fakeProfile } as Record<string, unknown>;
    delete staleProfile.free_monthly_scan_limit;
    loginWithProfile(staleProfile as unknown as UserProfile);

    const { result } = renderHook(() => useScanQuota(), {
      wrapper: wrapper(),
    });

    await waitFor(() =>
      expect(result.current.scanLimit).toBe(FREE_MONTHLY_SCAN_LIMIT),
    );
  });

  it("falls back to FREE_MONTHLY_SCAN_LIMIT for an unauthenticated user", () => {
    const { result } = renderHook(() => useScanQuota(), {
      wrapper: wrapper(),
    });

    expect(result.current.scanLimit).toBe(FREE_MONTHLY_SCAN_LIMIT);
  });

  it("returns Infinity for Pro users regardless of free_monthly_scan_limit", async () => {
    loginWithProfile({
      ...fakeProfile,
      free_monthly_scan_limit: 45,
      is_pro: true,
    });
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
            resets_at: null,
          },
          message: "ok",
        }),
      ),
    );

    const { result } = renderHook(() => useScanQuota(), {
      wrapper: wrapper(),
    });

    await waitFor(() => expect(result.current.isPro).toBe(true));
    expect(result.current.scanLimit).toBe(Infinity);
  });
});
