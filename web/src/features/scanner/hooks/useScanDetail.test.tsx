import { describe, expect, it, beforeEach } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { http, HttpResponse } from "msw";
import type { PropsWithChildren } from "react";

import { useScanDetail } from "@/features/scanner/hooks/useScanDetail";
import { initAuthBridge, API_BASE_URL } from "@/shared/api";
import { useAuthStore } from "@/features/auth/stores/auth";
import { mapUserProfileToUser } from "@/features/auth/mappers/userMapper";
import { server } from "@/test/mocks/server";
import { fakeProfile } from "@/test/mocks/handlers";
import { saveScansToCache } from "@/shared/db/db";
import { appWrapper, goOffline, goOnline } from "@/test/offline";

initAuthBridge();

function wrapper() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return ({ children }: PropsWithChildren) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
}

describe("useScanDetail", () => {
  beforeEach(() => {
    localStorage.clear();
    useAuthStore.getState().clearAuth();
    useAuthStore.getState().setSession({
      access: "access.tok",
      refresh: "refresh.tok",
      user: mapUserProfileToUser(fakeProfile),
    });
  });

  it("loads a single scan and maps it to the camelCase domain shape", async () => {
    server.use(
      http.get(`${API_BASE_URL}/scanner/history/:id/`, () =>
        HttpResponse.json({
          data: {
            id: 7,
            product_name: "Galletas de arroz",
            verdict: "ok",
            risk_level: "safe",
            analysis_text: "Sin TACC.",
            triggered_conditions: [],
            created_at: "2026-05-24T14:03:11Z",
          },
        }),
      ),
    );

    const { result } = renderHook(() => useScanDetail(7), {
      wrapper: wrapper(),
    });

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.scan?.productName).toBe("Galletas de arroz");
    expect(result.current.scan?.riskLevel).toBe("safe");
    expect(result.current.isError).toBe(false);
  });

  it("does not fetch when id is undefined", () => {
    const { result } = renderHook(() => useScanDetail(undefined), {
      wrapper: wrapper(),
    });

    expect(result.current.scan).toBeUndefined();
    expect(result.current.isLoading).toBe(false);
  });

  it("surfaces an error when the scan can't be loaded", async () => {
    server.use(
      http.get(`${API_BASE_URL}/scanner/history/:id/`, () =>
        HttpResponse.json({ detail: "not found" }, { status: 404 }),
      ),
    );

    const { result } = renderHook(() => useScanDetail(999), {
      wrapper: wrapper(),
    });

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.scan).toBeUndefined();
  });

  it("opens a scan saved on the device offline, by its URL id", async () => {
    await saveScansToCache([
      {
        id: 7,
        product_name: "Galletas de arroz",
        verdict: "ok",
        risk_level: "safe",
        analysis_text: "Sin TACC.",
        triggered_conditions: [],
        scanned_at: "2026-05-24T14:03:11Z",
      },
    ]);
    goOffline();
    try {
      const { result } = renderHook(() => useScanDetail("7"), {
        wrapper: appWrapper(),
      });
      await waitFor(() =>
        expect(result.current.scan?.productName).toBe("Galletas de arroz"),
      );
    } finally {
      goOnline();
    }
  });
});
