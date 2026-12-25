import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { http, HttpResponse } from "msw";

import { useAuthStore } from "@/features/auth/stores/auth";
import { API_BASE_URL, initAuthBridge, request } from "@/shared/api";
import { isNetworkError } from "@/shared/sync/sendOrQueue";
import { server } from "@/test/mocks/server";

const REFRESH_URL = `${API_BASE_URL}/auth/refresh/`;

const failure = async (): Promise<unknown> =>
  request("/private/").then(
    () => undefined,
    (err: unknown) => err,
  );

describe("auth bridge: refresh after a 401", () => {
  beforeAll(() => initAuthBridge());

  beforeEach(() => {
    useAuthStore.setState({ access: "OLD", refresh: "REFRESH" });
    server.use(
      http.get(`${API_BASE_URL}/private/`, () =>
        HttpResponse.json({ detail: "expired" }, { status: 401 }),
      ),
    );
  });

  it("keeps the session and reports the lost connection", async () => {
    server.use(http.post(REFRESH_URL, () => HttpResponse.error()));

    expect(isNetworkError(await failure())).toBe(true);
    expect(useAuthStore.getState().refresh).toBe("REFRESH");
  });

  it("keeps the session when the server is down", async () => {
    server.use(
      http.post(REFRESH_URL, () => new HttpResponse(null, { status: 502 })),
    );

    expect(await failure()).toMatchObject({ status: 502 });
    expect(useAuthStore.getState().refresh).toBe("REFRESH");
  });

  it("ends the session when the server refuses the refresh token", async () => {
    server.use(
      http.post(REFRESH_URL, () =>
        HttpResponse.json({ detail: "blacklisted" }, { status: 401 }),
      ),
    );

    expect(await failure()).toMatchObject({ status: 401 });
    expect(useAuthStore.getState().refresh).toBeNull();
  });
});
