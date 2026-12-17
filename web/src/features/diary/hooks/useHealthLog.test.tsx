import { describe, expect, it, beforeEach } from "vitest";
import { renderHook, waitFor, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { PropsWithChildren } from "react";

import { useHealthLog } from "@/features/diary/hooks/useHealthLog";
import { initAuthBridge } from "@/shared/api";
import { useAuthStore } from "@/features/auth/stores/auth";
import { mapUserProfileToUser } from "@/features/auth/mappers/userMapper";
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

describe("useHealthLog", () => {
  beforeEach(() => {
    localStorage.clear();
    useAuthStore.getState().clearAuth();
    useAuthStore.getState().setSession({
      access: "access.tok",
      refresh: "refresh.tok",
      user: mapUserProfileToUser(fakeProfile),
    });
  });

  it("loads log + week + avgGlucose", async () => {
    const { result } = renderHook(() => useHealthLog("2026-05-19"), {
      wrapper: wrapper(),
    });

    await waitFor(() => {
      expect(result.current.log?.energyLevel).toBe(4);
    });
    expect(result.current.log?.skinStatus).toBe("clear");

    await waitFor(() => {
      expect(result.current.avgGlucose).toBe(95);
    });
    expect(result.current.week).toHaveLength(1);
  });

  it("save mutates and resolves new log", async () => {
    const { result } = renderHook(() => useHealthLog("2026-05-19"), {
      wrapper: wrapper(),
    });
    await waitFor(() => expect(result.current.log).toBeDefined());

    let saved: Awaited<ReturnType<typeof result.current.save>> | undefined;
    await act(async () => {
      saved = await result.current.save({
        skinStatus: "moderate",
        glucoseMgDl: 110,
        energyLevel: 3,
      });
    });
    expect(saved?.skinStatus).toBe("moderate");
    expect(saved?.energyLevel).toBe(3);
  });
});
