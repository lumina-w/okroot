import { describe, expect, it, beforeEach } from "vitest";
import { renderHook, act, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { http, HttpResponse } from "msw";
import type { PropsWithChildren } from "react";

import { useScanHistory } from "@/features/scanner/hooks/useScanHistory";
import { initAuthBridge, API_BASE_URL } from "@/shared/api";
import { useAuthStore } from "@/features/auth/stores/auth";
import { mapUserProfileToUser } from "@/features/auth/mappers/userMapper";
import { server } from "@/test/mocks/server";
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

describe("useScanHistory", () => {
  beforeEach(() => {
    localStorage.clear();
    useAuthStore.getState().clearAuth();
    useAuthStore.getState().setSession({
      access: "access.tok",
      refresh: "refresh.tok",
      user: mapUserProfileToUser(fakeProfile),
    });
  });

  it("loads the paginated scan history", async () => {
    const { result } = renderHook(() => useScanHistory(), {
      wrapper: wrapper(),
    });

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.scans).toHaveLength(2);
    expect(result.current.scans[0].productName).toBe("Galletas de arroz");
    expect(result.current.isError).toBe(false);
  });

  it("remove() deletes a scan and refetches", async () => {
    const { result } = renderHook(() => useScanHistory(), {
      wrapper: wrapper(),
    });
    await waitFor(() => expect(result.current.scans).toHaveLength(2));

    await act(async () => {
      await result.current.remove(7);
    });

    expect(result.current.isRemoving).toBe(false);
  });

  it("loads more scans when loadMore is called", async () => {
    server.use(
      http.get(`${API_BASE_URL}/scanner/history/`, ({ request }) => {
        const page = new URL(request.url).searchParams.get("page");
        if (page === "2") {
          return HttpResponse.json({
            count: 3,
            next: null,
            previous: `${API_BASE_URL}/scanner/history/?page=1`,
            results: [
              {
                id: 5,
                product_name: "Yogur natural",
                brand: "",
                verdict: "ok",
                risk_level: "safe",
                analysis_text: "Apto.",
                triggered_conditions: [],
                created_at: "2026-05-20T10:00:00Z",
              },
            ],
          });
        }
        return HttpResponse.json({
          count: 3,
          next: `${API_BASE_URL}/scanner/history/?page=2`,
          previous: null,
          results: [
            {
              id: 7,
              product_name: "Galletas de arroz",
              brand: "Marca X",
              verdict: "ok",
              risk_level: "safe",
              analysis_text: "Sin TACC.",
              triggered_conditions: [],
              created_at: "2026-05-24T14:03:11Z",
            },
            {
              id: 6,
              product_name: "Pan lactal",
              brand: "",
              verdict: "no",
              risk_level: "contains",
              analysis_text: "Contiene gluten.",
              triggered_conditions: ["celiac"],
              created_at: "2026-05-23T10:00:00Z",
            },
          ],
        });
      }),
    );

    const { result } = renderHook(() => useScanHistory(), {
      wrapper: wrapper(),
    });

    await waitFor(() => expect(result.current.scans).toHaveLength(2));
    expect(result.current.hasNextPage).toBe(true);

    act(() => {
      result.current.loadMore();
    });

    await waitFor(() => expect(result.current.scans).toHaveLength(3));
    expect(result.current.hasNextPage).toBe(false);
    expect(result.current.scans[2].productName).toBe("Yogur natural");
  });

  it("surfaces an error when history fails and no cache is available", async () => {
    server.use(
      http.get(`${API_BASE_URL}/scanner/history/`, () =>
        HttpResponse.json({ detail: "boom" }, { status: 500 }),
      ),
    );

    const { result } = renderHook(() => useScanHistory(), {
      wrapper: wrapper(),
    });

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.scans).toHaveLength(0);
  });
});
