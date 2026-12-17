import { describe, expect, it, beforeEach } from "vitest";

import { configureApiAuth, isApiError, request } from "@/shared/api";
import { authApi } from "@/features/auth/api/authApi";
import { server } from "@/test/mocks/server";
import { http, HttpResponse } from "msw";
import { API_BASE_URL } from "@/shared/api";
import { fakeAccess, fakeRefresh } from "@/test/mocks/handlers";

describe("api fetch wrapper", () => {
  beforeEach(() => {
    configureApiAuth({
      getAccessToken: () => null,
      refreshAccessToken: async () => null,
      onUnauthorized: () => {},
    });
  });

  it("maps 401 to unauthorized ApiError", async () => {
    try {
      await authApi.login({ email: "ana@test.com", password: "WRONG" });
      throw new Error("expected reject");
    } catch (err) {
      expect(isApiError(err)).toBe(true);
      if (isApiError(err)) {
        expect(err.status).toBe(401);
        expect(err.code).toBe("unauthorized");
      }
    }
  });

  it("maps 400 with field errors to ApiError.fields", async () => {
    try {
      await authApi.register({
        email: "dup@test.com",
        name: "Dup",
        password: "longenough",
      });
      throw new Error("expected reject");
    } catch (err) {
      expect(isApiError(err)).toBe(true);
      if (isApiError(err)) {
        expect(err.status).toBe(400);
        expect(err.fields?.email).toEqual(["Already in use"]);
        expect(err.message).toBe("Email ya existe");
      }
    }
  });

  it("register success returns AuthResponse", async () => {
    const res = await authApi.register({
      email: "new@test.com",
      name: "New",
      password: "super-secret",
    });
    expect(res.access).toBe(fakeAccess);
    expect(res.refresh).toBe(fakeRefresh);
    expect(res.user.email).toBe("new@test.com");
    expect(res.user.name).toBe("New");
  });

  it("refresh sends body without Authorization header", async () => {
    let received: { auth: string | null; body: unknown } = {
      auth: "__INIT__",
      body: null,
    };
    server.use(
      http.post(`${API_BASE_URL}/auth/refresh/`, async ({ request: req }) => {
        received = {
          auth: req.headers.get("authorization"),
          body: await req.json(),
        };
        return HttpResponse.json({
          access: "NEW_ACCESS",
          refresh: "NEW_REFRESH",
        });
      }),
    );
    configureApiAuth({
      getAccessToken: () => "SHOULD_NOT_BE_SENT",
      refreshAccessToken: async () => null,
      onUnauthorized: () => {},
    });

    const res = await authApi.refresh({ refresh: "r.tok" });
    expect(received.auth).toBeNull();
    expect(received.body).toEqual({ refresh: "r.tok" });
    expect(res).toEqual({ access: "NEW_ACCESS", refresh: "NEW_REFRESH" });
  });

  it("refresh 401 surfaces normalized error with code", async () => {
    server.use(
      http.post(`${API_BASE_URL}/auth/refresh/`, () =>
        HttpResponse.json(
          { detail: "Token is blacklisted", code: "token_not_valid" },
          { status: 401 },
        ),
      ),
    );
    try {
      await authApi.refresh({ refresh: "blacklisted" });
      throw new Error("expected reject");
    } catch (err) {
      expect(isApiError(err)).toBe(true);
      if (isApiError(err)) {
        expect(err.status).toBe(401);
        expect(err.message).toBe("Token is blacklisted");
        expect(err.code).toBe("token_not_valid");
      }
    }
  });

  it("login success returns AuthResponse with tokens + user", async () => {
    const res = await authApi.login({
      email: "ana@test.com",
      password: "good-pass",
    });
    expect(res.access).toBe(fakeAccess);
    expect(res.refresh).toBe(fakeRefresh);
    expect(res.user.email).toBe("ana@test.com");
  });

  it("login maps the snake_case profile envelope to a camelCase user", async () => {
    const res = await authApi.login({
      email: "ana@test.com",
      password: "good-pass",
    });
    // These would be `undefined` if the raw envelope were returned unmapped.
    expect(res.user.onboardingComplete).toBe(true);
    expect(res.user.isCeliaca).toBe(false);
    expect(res.user.isDiabetica).toBe(false);
  });

  it("onboarding posts the payload then returns the canonical /me profile", async () => {
    let posted: unknown = null;
    server.use(
      http.post(
        `${API_BASE_URL}/auth/onboarding/`,
        async ({ request: req }) => {
          posted = await req.json();
          return HttpResponse.json({ data: { ok: true } });
        },
      ),
    );
    configureApiAuth({
      getAccessToken: () => "TOK",
      refreshAccessToken: async () => null,
      onUnauthorized: () => {},
    });

    const user = await authApi.onboarding({
      is_celiaca: true,
      is_diabetica: false,
      is_lactosa: false,
      fit_goal: "reduce_fat",
      age: 30,
      weight_kg: 60,
      height_cm: 165,
      activity_level: "sedentary",
    });

    expect(posted).toMatchObject({ is_celiaca: true, fit_goal: "reduce_fat" });
    // Mapped result comes from the follow-up GET /auth/me/.
    expect(user.email).toBe("ana@test.com");
    expect(user.onboardingComplete).toBe(true);
  });

  it("retries once after 401 when refresh provides a new access token", async () => {
    let attempt = 0;
    server.use(
      http.get(`${API_BASE_URL}/auth/me/`, ({ request: req }) => {
        attempt += 1;
        if (attempt === 1) {
          return HttpResponse.json({ detail: "expired" }, { status: 401 });
        }
        const auth = req.headers.get("authorization") ?? "";
        expect(auth).toBe("Bearer NEW_ACCESS");
        return HttpResponse.json({
          id: "u_1",
          email: "ana@test.com",
          name: "Ana",
          conditions: [],
        });
      }),
    );

    configureApiAuth({
      getAccessToken: () => "STALE_ACCESS",
      refreshAccessToken: async () => "NEW_ACCESS",
      onUnauthorized: () => {},
    });

    const me = await authApi.me();
    expect(me.email).toBe("ana@test.com");
    expect(attempt).toBe(2);
  });

  it("calls onUnauthorized when refresh returns null", async () => {
    let unauthorized = false;
    server.use(
      http.get(`${API_BASE_URL}/auth/me/`, () =>
        HttpResponse.json({ detail: "nope" }, { status: 401 }),
      ),
    );
    configureApiAuth({
      getAccessToken: () => "STALE",
      refreshAccessToken: async () => null,
      onUnauthorized: () => {
        unauthorized = true;
      },
    });

    await expect(authApi.me()).rejects.toMatchObject({ status: 401 });
    expect(unauthorized).toBe(true);
  });

  it("sends Authorization header when token is available", async () => {
    let received = "";
    server.use(
      http.get(`${API_BASE_URL}/ping`, ({ request: req }) => {
        received = req.headers.get("authorization") ?? "";
        return HttpResponse.json({ ok: true });
      }),
    );
    configureApiAuth({
      getAccessToken: () => "TOK",
      refreshAccessToken: async () => null,
      onUnauthorized: () => {},
    });
    await request("/ping");
    expect(received).toBe("Bearer TOK");
  });
});
