import { describe, expect, it, beforeEach, vi } from "vitest";
import { renderHook, act, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { http, HttpResponse } from "msw";
import type { PropsWithChildren } from "react";

import { useScanner } from "@/features/scanner/hooks/useScanner";
import { useScannerStore } from "@/features/scanner/stores/scanner";
import { initAuthBridge } from "@/shared/api";
import { useAuthStore } from "@/features/auth/stores/auth";
import { mapUserProfileToUser } from "@/features/auth/mappers/userMapper";
import { server } from "@/test/mocks/server";
import { API_BASE_URL } from "@/shared/api";
import { db } from "@/shared/db/db";
import { fakeProfile } from "@/test/mocks/handlers";
import { getPendingOps } from "@/shared/db/db";

initAuthBridge();

function wrapper() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return ({ children }: PropsWithChildren) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
}

function makeFile(bytes: number, type: string): File {
  return new File([new Uint8Array(bytes)], "x", { type });
}

describe("useScanner", () => {
  beforeEach(async () => {
    localStorage.clear();
    useAuthStore.getState().clearAuth();
    useAuthStore.getState().setSession({
      access: "access.tok",
      refresh: "refresh.tok",
      user: mapUserProfileToUser(fakeProfile),
    });
    try {
      await db.scans.clear();
    } catch {
      /* ignore — happy-dom may lack indexedDB */
    }
    useScannerStore.setState({ currentResult: null, history: [] });
  });

  it("analyze success maps the result to the camelCase domain shape", async () => {
    const { result } = renderHook(() => useScanner(), { wrapper: wrapper() });

    await act(async () => {
      await result.current.analyze(makeFile(1024, "image/jpeg"));
    });

    await waitFor(() => {
      expect(result.current.result?.verdict).toBe("no");
    });
    expect(result.current.result?.triggeredConditions).toEqual(["celiac"]);
    expect(result.current.result?.riskLevel).toBe("contains");
  });

  it("populates useScannerStore.history on a successful analyze (bug: was never wired)", async () => {
    expect(useScannerStore.getState().history).toEqual([]);

    const { result } = renderHook(() => useScanner(), { wrapper: wrapper() });

    await act(async () => {
      await result.current.analyze(makeFile(1024, "image/jpeg"));
    });

    await waitFor(() => {
      expect(useScannerStore.getState().history).toHaveLength(1);
    });
    const [entry] = useScannerStore.getState().history;
    expect(entry.verdict).toBe("no");
    expect(entry.triggered_conditions).toEqual(["celiac"]);
    expect(useScannerStore.getState().currentResult?.id).toBe(entry.id);
  });

  it("rejects invalid file before hitting network", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const { result } = renderHook(() => useScanner(), { wrapper: wrapper() });

    await act(async () => {
      await expect(
        result.current.analyze(makeFile(1024, "application/pdf")),
      ).rejects.toMatchObject({ code: "validation_error", validation: true });
    });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("rejects file > 5MB before hitting network", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const { result } = renderHook(() => useScanner(), { wrapper: wrapper() });

    await act(async () => {
      await expect(
        result.current.analyze(makeFile(6 * 1024 * 1024, "image/jpeg")),
      ).rejects.toMatchObject({ code: "validation_error" });
    });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("429 surfaces the monthly-limit error", async () => {
    server.use(
      http.post(`${API_BASE_URL}/scanner/analyze/`, () =>
        HttpResponse.json(
          { error: "Límite mensual alcanzado.", detail: "Agotaste tus escaneos." },
          { status: 429 },
        ),
      ),
    );

    const { result } = renderHook(() => useScanner(), { wrapper: wrapper() });

    await act(async () => {
      await expect(
        result.current.analyze(makeFile(1024, "image/jpeg")),
      ).rejects.toMatchObject({ status: 429 });
    });

    expect(result.current.error?.status).toBe(429);
  });

  it("400 surfaces ApiError", async () => {
    server.use(
      http.post(`${API_BASE_URL}/scanner/analyze/`, () =>
        HttpResponse.json(
          { error: "Invalid image", detail: { image_base64: ["bad"] } },
          { status: 400 },
        ),
      ),
    );

    const { result } = renderHook(() => useScanner(), { wrapper: wrapper() });

    await act(async () => {
      await expect(
        result.current.analyze(makeFile(1024, "image/jpeg")),
      ).rejects.toMatchObject({ status: 400, message: "Invalid image" });
    });
    expect(result.current.error?.status).toBe(400);
  });

  it("queues the scan once when the connection drops mid-request", async () => {
    let sentKey: unknown;
    server.use(
      http.post(`${API_BASE_URL}/scanner/analyze/`, async ({ request }) => {
        sentKey = ((await request.json()) as Record<string, unknown>)
          .idempotency_key;
        return HttpResponse.error();
      }),
    );
    const { result } = renderHook(() => useScanner(), { wrapper: wrapper() });
    await act(async () => {
      await expect(
        result.current.analyze(makeFile(1024, "image/jpeg")),
      ).rejects.toMatchObject({ code: "offline" });
    });
    const ops = await getPendingOps("pending");
    expect(ops).toHaveLength(1);
    expect(ops[0]).toMatchObject({ type: "scan", idempotencyKey: sentKey });
  });

  it("marks the scan lists as out of date after a new scan", async () => {
    const client = new QueryClient();
    client.setQueryData(["scans", "avoid", {}], "old");
    const { result } = renderHook(() => useScanner(), {
      wrapper: ({ children }: PropsWithChildren) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      ),
    });
    await act(async () => {
      await result.current.analyze(makeFile(1024, "image/jpeg"));
    });
    expect(client.getQueryState(["scans", "avoid", {}])?.isInvalidated).toBe(
      true,
    );
  });
});
