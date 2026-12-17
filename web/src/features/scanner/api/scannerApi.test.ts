import { describe, expect, it, beforeEach } from "vitest";
import { http, HttpResponse } from "msw";

import { configureApiAuth, isApiError, API_BASE_URL } from "@/shared/api";
import { scannerApi } from "@/features/scanner/api/scannerApi";
import { server } from "@/test/mocks/server";

describe("scannerApi.analyze", () => {
  beforeEach(() => {
    configureApiAuth({
      getAccessToken: () => "access.tok",
      refreshAccessToken: async () => null,
      onUnauthorized: () => {},
    });
  });

  it("sends JSON body + Bearer token", async () => {
    let received: { auth: string | null; body: unknown } = {
      auth: null,
      body: null,
    };
    server.use(
      http.post(`${API_BASE_URL}/scanner/analyze/`, async ({ request }) => {
        received = {
          auth: request.headers.get("authorization"),
          body: await request.json(),
        };
        return HttpResponse.json(
          {
            data: {
              id: 1,
              verdict: "ok",
              risk_level: "safe",
              analysis_text: "all good",
              triggered_conditions: [],
            },
            message: "ok",
          },
          { status: 201 },
        );
      }),
    );

    const res = await scannerApi.analyze({
      image_base64: "ABC",
      media_type: "image/jpeg",
      idempotency_key: "key-1",
    });
    expect(received.auth).toBe("Bearer access.tok");
    expect(received.body).toEqual({
      image_base64: "ABC",
      media_type: "image/jpeg",
      idempotency_key: "key-1",
    });
    expect(res.data.verdict).toBe("ok");
  });

  it("maps 429 to ApiError with rate_limited code", async () => {
    server.use(
      http.post(`${API_BASE_URL}/scanner/analyze/`, () =>
        HttpResponse.json({ detail: "Daily limit exceeded" }, { status: 429 }),
      ),
    );
    try {
      await scannerApi.analyze({ image_base64: "x", media_type: "image/jpeg" });
      throw new Error("expected reject");
    } catch (err) {
      expect(isApiError(err)).toBe(true);
      if (isApiError(err)) {
        expect(err.status).toBe(429);
        expect(err.code).toBe("rate_limited");
        expect(err.message).toBe("Daily limit exceeded");
      }
    }
  });

  it("maps 400 to ApiError with field info", async () => {
    server.use(
      http.post(`${API_BASE_URL}/scanner/analyze/`, () =>
        HttpResponse.json(
          { error: "Invalid image", detail: { image_base64: ["too small"] } },
          { status: 400 },
        ),
      ),
    );
    try {
      await scannerApi.analyze({ image_base64: "x", media_type: "image/jpeg" });
      throw new Error("expected reject");
    } catch (err) {
      expect(isApiError(err)).toBe(true);
      if (isApiError(err)) {
        expect(err.status).toBe(400);
        expect(err.message).toBe("Invalid image");
        expect(err.fields?.image_base64).toEqual(["too small"]);
      }
    }
  });

  it("maps 503 to server_error", async () => {
    server.use(
      http.post(`${API_BASE_URL}/scanner/analyze/`, () =>
        HttpResponse.json({ detail: "Service unavailable" }, { status: 503 }),
      ),
    );
    try {
      await scannerApi.analyze({ image_base64: "x", media_type: "image/jpeg" });
      throw new Error("expected reject");
    } catch (err) {
      expect(isApiError(err)).toBe(true);
      if (isApiError(err)) {
        expect(err.status).toBe(503);
        expect(err.message).toBe("Service unavailable");
      }
    }
  });

  it("idempotency_key roundtrips to the request body", async () => {
    let captured: unknown = null;
    server.use(
      http.post(`${API_BASE_URL}/scanner/analyze/`, async ({ request }) => {
        captured = await request.json();
        return HttpResponse.json(
          {
            data: {
              id: "reused",
              verdict: "ok",
              risk_level: "safe",
              analysis_text: "",
              triggered_conditions: [],
            },
          },
          { status: 200 },
        );
      }),
    );

    const res = await scannerApi.analyze({
      image_base64: "A",
      media_type: "image/png",
      idempotency_key: "idem-42",
    });
    expect((captured as { idempotency_key?: string }).idempotency_key).toBe(
      "idem-42",
    );
    expect(res.data.id).toBe("reused");
  });
});

describe("scannerApi history", () => {
  beforeEach(() => {
    configureApiAuth({
      getAccessToken: () => "access.tok",
      refreshAccessToken: async () => null,
      onUnauthorized: () => {},
    });
  });

  it("listScans returns the paginated results", async () => {
    const res = await scannerApi.listScans();
    expect(res.count).toBe(2);
    expect(res.results).toHaveLength(2);
    expect(res.results[0].product_name).toBe("Galletas de arroz");
    expect(res.results[0].verdict).toBe("ok");
  });

  it("deleteScan resolves on 204", async () => {
    await expect(scannerApi.deleteScan(7)).resolves.toBeNull();
  });

  it("getScan returns the raw ScanEntry for a single id", async () => {
    server.use(
      http.get(`${API_BASE_URL}/scanner/history/:id/`, () =>
        HttpResponse.json({
          data: {
            id: 7,
            product_name: "Galletas de arroz",
            brand: "Marca X",
            verdict: "ok",
            risk_level: "safe",
            analysis_text: "Sin TACC.",
            triggered_conditions: [],
            created_at: "2026-05-24T14:03:11Z",
          },
        }),
      ),
    );

    const scan = await scannerApi.getScan(7);
    expect(scan.id).toBe(7);
    expect(scan.product_name).toBe("Galletas de arroz");
    expect(scan.verdict).toBe("ok");
  });

  it("getScan tolerates an unwrapped (envelope-free) response", async () => {
    server.use(
      http.get(`${API_BASE_URL}/scanner/history/:id/`, () =>
        HttpResponse.json({
          id: 9,
          verdict: "caution",
          risk_level: "trace_risk",
          analysis_text: "Puede contener trazas.",
          triggered_conditions: [],
        }),
      ),
    );

    const scan = await scannerApi.getScan(9);
    expect(scan.id).toBe(9);
    expect(scan.verdict).toBe("caution");
  });
});
