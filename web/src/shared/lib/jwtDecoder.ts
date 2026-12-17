export interface JWTPayload {
  token_type: "access" | "refresh";
  exp: number;
  iat: number;
  jti: string;
  user_id: number;
}

function base64UrlDecode(input: string): string {
  const base64 = input.replace(/-/g, "+").replace(/_/g, "/");
  const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
  if (typeof atob === "function") return atob(padded);
  return Buffer.from(padded, "base64").toString("binary");
}

export function decodeJWT(token: string): JWTPayload | null {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;

    const decoded = JSON.parse(base64UrlDecode(parts[1]));

    if (
      typeof decoded?.exp !== "number" ||
      typeof decoded?.user_id !== "number"
    ) {
      return null;
    }

    return {
      token_type: decoded.token_type,
      exp: decoded.exp,
      iat: decoded.iat,
      jti: decoded.jti,
      user_id: decoded.user_id,
    };
  } catch {
    return null;
  }
}

export function isTokenExpired(token: string): boolean {
  const payload = decodeJWT(token);
  if (!payload) return true;
  return payload.exp * 1000 < Date.now();
}

export function tokenExpiresAtMs(token: string): number | null {
  const payload = decodeJWT(token);
  if (!payload?.exp) return null;
  return payload.exp * 1000;
}

export function tokenUserId(token: string): number | null {
  const payload = decodeJWT(token);
  return payload?.user_id ?? null;
}
