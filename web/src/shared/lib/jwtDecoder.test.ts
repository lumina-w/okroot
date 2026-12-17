import { describe, expect, it, vi, afterEach } from "vitest";

import {
  decodeJWT,
  isTokenExpired,
  tokenExpiresAtMs,
  tokenUserId,
} from "@/shared/lib/jwtDecoder";

function makeToken(payload: Record<string, unknown>): string {
  const header = Buffer.from('{"alg":"HS256","typ":"JWT"}').toString(
    "base64url",
  );
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${header}.${body}.sig`;
}

describe("decodeJWT", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("extracts user_id (not sub)", () => {
    const token = makeToken({
      token_type: "access",
      exp: 9999999999,
      iat: 1,
      jti: "abc",
      user_id: 42,
      sub: "should-be-ignored",
    });
    const payload = decodeJWT(token);
    expect(payload?.user_id).toBe(42);
    expect(payload?.token_type).toBe("access");
  });

  it("returns null for malformed token", () => {
    expect(decodeJWT("not-a-jwt")).toBeNull();
    expect(decodeJWT("a.b")).toBeNull();
    expect(decodeJWT("")).toBeNull();
  });

  it("returns null when required claims missing", () => {
    const token = makeToken({ foo: "bar" });
    expect(decodeJWT(token)).toBeNull();
  });

  it("returns null on invalid base64 payload", () => {
    expect(decodeJWT("header.!!!.sig")).toBeNull();
  });
});

describe("isTokenExpired", () => {
  afterEach(() => vi.useRealTimers());

  it("returns false when exp > now", () => {
    const token = makeToken({
      token_type: "access",
      exp: Math.floor(Date.now() / 1000) + 3600,
      iat: 1,
      jti: "x",
      user_id: 1,
    });
    expect(isTokenExpired(token)).toBe(false);
  });

  it("returns true when exp < now", () => {
    const token = makeToken({
      token_type: "access",
      exp: Math.floor(Date.now() / 1000) - 10,
      iat: 1,
      jti: "x",
      user_id: 1,
    });
    expect(isTokenExpired(token)).toBe(true);
  });

  it("returns true when token is malformed", () => {
    expect(isTokenExpired("garbage")).toBe(true);
  });
});

describe("tokenExpiresAtMs / tokenUserId", () => {
  it("returns exp in milliseconds", () => {
    const token = makeToken({
      token_type: "access",
      exp: 1700000000,
      iat: 1,
      jti: "x",
      user_id: 7,
    });
    expect(tokenExpiresAtMs(token)).toBe(1700000000 * 1000);
    expect(tokenUserId(token)).toBe(7);
  });

  it("returns null for invalid tokens", () => {
    expect(tokenExpiresAtMs("garbage")).toBeNull();
    expect(tokenUserId("garbage")).toBeNull();
  });
});
