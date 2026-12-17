import { describe, expect, it, beforeEach } from "vitest";
import { renderHook, waitFor, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { http, HttpResponse } from "msw";
import type { PropsWithChildren } from "react";

import { useAuth } from "@/features/auth/hooks/useAuth";
import { useAuthStore } from "@/features/auth/stores/auth";
import { initAuthBridge } from "@/shared/api";
import { server } from "@/test/mocks/server";
import { API_BASE_URL } from "@/shared/api";
import { fakeUser } from "@/test/mocks/handlers";

function makeAccessToken(expSecondsFromNow: number): string {
  const header = Buffer.from('{"alg":"HS256","typ":"JWT"}').toString(
    "base64url",
  );
  const payload = Buffer.from(
    JSON.stringify({
      token_type: "access",
      exp: Math.floor(Date.now() / 1000) + expSecondsFromNow,
      iat: Math.floor(Date.now() / 1000),
      jti: "test",
      user_id: 1,
    }),
  ).toString("base64url");
  return `${header}.${payload}.sig`;
}

initAuthBridge();

function wrapper() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return ({ children }: PropsWithChildren) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
}

describe("useAuth", () => {
  beforeEach(() => {
    localStorage.clear();
    useAuthStore.getState().clearAuth();
  });

  it("login success populates store + sets isLogged", async () => {
    const { result } = renderHook(() => useAuth(), { wrapper: wrapper() });

    expect(result.current.isLogged).toBe(false);

    await act(async () => {
      await result.current.login({
        email: "ana@test.com",
        password: "good-pass",
      });
    });

    await waitFor(() => {
      expect(result.current.isLogged).toBe(true);
    });

    expect(result.current.user?.email).toBe("ana@test.com");
    expect(useAuthStore.getState().access).toBeTruthy();
  });

  it("login 401 surfaces ApiError", async () => {
    const { result } = renderHook(() => useAuth(), { wrapper: wrapper() });

    await act(async () => {
      await expect(
        result.current.login({ email: "ana@test.com", password: "WRONG" }),
      ).rejects.toMatchObject({ status: 401, code: "unauthorized" });
    });

    expect(result.current.isLogged).toBe(false);
  });

  it("Google login exchanges a credential and persists the session", async () => {
    const { result } = renderHook(() => useAuth(), { wrapper: wrapper() });

    await act(async () => {
      await result.current.googleLogin({
        credential: "valid-google-credential",
      });
    });

    await waitFor(() => {
      expect(result.current.isLogged).toBe(true);
    });
    expect(result.current.user?.email).toBe("ana@test.com");
    expect(result.current.user?.onboardingComplete).toBe(false);
  });

  it("logout clears store + calls backend", async () => {
    let calledLogout = false;
    server.use(
      http.post(`${API_BASE_URL}/auth/logout/`, () => {
        calledLogout = true;
        return new HttpResponse(null, { status: 204 });
      }),
    );

    const { result } = renderHook(() => useAuth(), { wrapper: wrapper() });

    await act(async () => {
      await result.current.login({
        email: "ana@test.com",
        password: "good-pass",
      });
    });
    expect(result.current.isLogged).toBe(true);

    await act(async () => {
      await result.current.logout();
    });

    expect(calledLogout).toBe(true);
    expect(result.current.isLogged).toBe(false);
    expect(useAuthStore.getState().access).toBeNull();
  });

  it("me query hydrates user when access token is present", async () => {
    useAuthStore.getState().setSession({
      access: "fake.access.token",
      refresh: "fake.refresh.token",
      user: { ...fakeUser, name: "Stale" },
    });

    const { result } = renderHook(() => useAuth(), { wrapper: wrapper() });

    await waitFor(() => {
      expect(result.current.user?.name).toBe("Ana");
    });
  });

  it("proactively refreshes access (and refresh) token before expiry", async () => {
    const aboutToExpire = makeAccessToken(60);
    let refreshCalls = 0;
    server.use(
      http.post(`${API_BASE_URL}/auth/refresh/`, async ({ request }) => {
        refreshCalls += 1;
        const auth = request.headers.get("authorization");
        const body = (await request.json()) as { refresh?: string };
        expect(auth).toBeNull();
        expect(body.refresh).toBe("r.tok");
        return HttpResponse.json({
          access: makeAccessToken(3600),
          refresh: "rotated.refresh",
        });
      }),
    );

    useAuthStore.getState().setSession({
      access: aboutToExpire,
      refresh: "r.tok",
      user: fakeUser,
    });

    renderHook(() => useAuth(), { wrapper: wrapper() });

    await waitFor(
      () => {
        expect(refreshCalls).toBe(1);
      },
      { timeout: 2000 },
    );

    await waitFor(() => {
      const state = useAuthStore.getState();
      expect(state.access).not.toBe(aboutToExpire);
      expect(state.refresh).toBe("rotated.refresh");
    });
  });

  it("logs out when proactive refresh fails (401)", async () => {
    const aboutToExpire = makeAccessToken(60);
    server.use(
      http.post(`${API_BASE_URL}/auth/refresh/`, () =>
        HttpResponse.json(
          { detail: "Token is blacklisted", code: "token_not_valid" },
          { status: 401 },
        ),
      ),
    );

    useAuthStore.getState().setSession({
      access: aboutToExpire,
      refresh: "dead.tok",
      user: fakeUser,
    });

    renderHook(() => useAuth(), { wrapper: wrapper() });

    await waitFor(
      () => {
        expect(useAuthStore.getState().access).toBeNull();
      },
      { timeout: 2000 },
    );
  });

  it("register success persists session", async () => {
    const { result } = renderHook(() => useAuth(), { wrapper: wrapper() });

    await act(async () => {
      await result.current.register({
        email: "new@test.com",
        name: "New",
        password: "super-secret",
      });
    });

    await waitFor(() => {
      expect(result.current.isLogged).toBe(true);
    });
    expect(result.current.user?.email).toBe("new@test.com");
  });

  it("register → logout → login restores the backend profile (mapped)", async () => {
    const { result } = renderHook(() => useAuth(), { wrapper: wrapper() });

    await act(async () => {
      await result.current.register({
        email: "ana@test.com",
        name: "Ana",
        password: "super-secret",
      });
    });
    await waitFor(() => expect(result.current.isLogged).toBe(true));

    await act(async () => {
      await result.current.logout();
    });
    expect(result.current.isLogged).toBe(false);
    expect(result.current.user).toBeNull();

    await act(async () => {
      await result.current.login({
        email: "ana@test.com",
        password: "good-pass",
      });
    });
    await waitFor(() => expect(result.current.isLogged).toBe(true));

    // Profile restored from GET /auth/me/, mapped to camelCase — before the
    // fix these fields were `undefined` (raw snake_case envelope).
    expect(result.current.user?.email).toBe("ana@test.com");
    expect(result.current.user?.onboardingComplete).toBe(true);
    expect(result.current.user?.isCeliaca).toBe(false);
  });
});
