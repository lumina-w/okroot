import { normalizeError } from "@/shared/api/errorNormalizer";
import type { ApiError, ApiErrorCode } from "@/shared/types/http";
import { apiRoutes } from "@/shared/api/routes";
import { useGlobalLoaderStore } from "@/shared/stores/globalLoader";

export { apiRoutes };
export {
  decodeJWT,
  isTokenExpired,
  tokenExpiresAtMs,
  tokenUserId,
} from "@/shared/lib/jwtDecoder";
export type { JWTPayload } from "@/shared/lib/jwtDecoder";
export { normalizeError } from "@/shared/api/errorNormalizer";
export type { NormalizedError } from "@/shared/api/errorNormalizer";

export const API_BASE_URL: string =
  import.meta.env.VITE_API_BASE_URL ||
  (import.meta.env.DEV
    ? "http://api.okroot.localhost:8002/api"
    : "https://app.okroot.co/api");

/* ── Token providers (set by auth store) ──────────────────────── */

type TokenGetter = () => string | null;
type RefreshHandler = () => Promise<string | null>;
type UnauthorizedHandler = () => void;

let getAccessToken: TokenGetter = () => null;
let refreshAccessToken: RefreshHandler = async () => null;
let onUnauthorized: UnauthorizedHandler = () => {};

export function configureApiAuth(opts: {
  getAccessToken: TokenGetter;
  refreshAccessToken: RefreshHandler;
  onUnauthorized: UnauthorizedHandler;
}): void {
  getAccessToken = opts.getAccessToken;
  refreshAccessToken = opts.refreshAccessToken;
  onUnauthorized = opts.onUnauthorized;
}

/* ── Error mapping ────────────────────────────────────────────── */

function statusToCode(status: number): ApiErrorCode {
  if (status === 400) return "bad_request";
  if (status === 401) return "unauthorized";
  if (status === 403) return "forbidden";
  if (status === 404) return "not_found";
  if (status === 429) return "rate_limited";
  if (status >= 500) return "server_error";
  return "unknown";
}

function statusToMessage(status: number, fallback?: string): string {
  if (status === 400)
    return fallback ?? "Datos inválidos. Revisa el formulario.";
  if (status === 401) return "Credenciales inválidas.";
  if (status === 403) return "No tienes permiso para hacer esto.";
  if (status === 404) return "Recurso no encontrado.";
  if (status === 429) return "Demasiados intentos. Prueba en un rato.";
  if (status >= 500) return "Error del servidor. Intenta de nuevo.";
  return fallback ?? "Ocurrió un error inesperado.";
}

/** `message` prefers the envelope's `error`; this keeps its `detail` text too. */
interface DetailedApiError extends ApiError {
  detail?: string;
}

function buildApiError(status: number, body: unknown): DetailedApiError {
  const normalized = normalizeError(body, status);
  const code: ApiErrorCode | string =
    normalized.code && normalized.code !== "unknown_error"
      ? normalized.code
      : statusToCode(status);

  let fields: Record<string, string[]> | undefined;
  if (body && typeof body === "object") {
    const obj = body as Record<string, unknown>;
    const collected: Record<string, string[]> = {};
    for (const [key, val] of Object.entries(obj)) {
      if (Array.isArray(val) && val.every((v) => typeof v === "string")) {
        collected[key] = val as string[];
      }
    }
    const detail = obj.detail;
    if (detail && typeof detail === "object" && !Array.isArray(detail)) {
      for (const [key, val] of Object.entries(
        detail as Record<string, unknown>,
      )) {
        if (Array.isArray(val) && val.every((v) => typeof v === "string")) {
          collected[key] = val as string[];
        } else if (typeof val === "string") {
          collected[key] = [val];
        }
      }
    }
    if (Object.keys(collected).length > 0) fields = collected;
  }

  const message =
    normalized.message === "Ocurrió un error inesperado."
      ? statusToMessage(status)
      : normalized.message;

  const rawDetail =
    body && typeof body === "object" && "detail" in body
      ? body.detail
      : undefined;

  return {
    status,
    code,
    message,
    fields,
    field: normalized.field,
    ...(typeof rawDetail === "string" ? { detail: rawDetail } : {}),
  };
}

/** The `detail` text of an API error, when the backend sent one. */
export function apiErrorDetail(err: unknown): string | undefined {
  return isApiError(err) ? (err as DetailedApiError).detail : undefined;
}

export function isApiError(err: unknown): err is ApiError {
  return (
    typeof err === "object" &&
    err !== null &&
    "status" in err &&
    "code" in err &&
    "message" in err
  );
}

const SESSION_REJECTED_STATUSES = new Set([400, 401, 403]);

/**
 * The server refused the refresh token. A lost connection, a 429 or a 5xx says
 * nothing about the session, so it must survive those.
 */
export function isSessionRejected(err: unknown): boolean {
  return isApiError(err) && SESSION_REJECTED_STATUSES.has(err.status);
}

/**
 * Unwrap the backend's standard `{ data, message }` envelope. Most JWT
 * endpoints (me, profile, onboarding, …) wrap their payload in `data`,
 * while register/login return the token envelope raw. Returns `res.data`
 * when present, otherwise `res` unchanged — safe for both shapes.
 */
export function unwrapData<T>(res: unknown): T {
  if (res && typeof res === "object" && "data" in res) {
    return (res as { data: T }).data;
  }
  return res as T;
}

/* ── Fetch wrapper ────────────────────────────────────────────── */

interface RequestOptions extends Omit<RequestInit, "body" | "headers"> {
  body?: unknown;
  headers?: Record<string, string>;
  /** Skip Authorization header (used for login/register/refresh). */
  skipAuth?: boolean;
  /** Skip 401 → refresh retry (used for refresh endpoint itself). */
  skipRefresh?: boolean;
  /** Skip the global OKroot loader overlay for background requests. */
  skipGlobalLoader?: boolean;
}

async function parseBody(res: Response): Promise<unknown> {
  if (res.status === 204) return null;
  const ct = res.headers.get("content-type") ?? "";
  if (ct.includes("application/json")) {
    try {
      return await res.json();
    } catch {
      return null;
    }
  }
  try {
    return await res.text();
  } catch {
    return null;
  }
}

let pendingRefresh: Promise<string | null> | null = null;

function refreshOnce(): Promise<string | null> {
  if (!pendingRefresh) {
    pendingRefresh = refreshAccessToken().finally(() => {
      pendingRefresh = null;
    });
  }
  return pendingRefresh;
}

async function rawRequest<T>(
  path: string,
  opts: RequestOptions,
  accessToken: string | null,
): Promise<T> {
  const url = path.startsWith("http") ? path : `${API_BASE_URL}${path}`;
  const headers: Record<string, string> = {
    Accept: "application/json",
    ...(opts.headers ?? {}),
  };

  let body: BodyInit | undefined;
  if (opts.body !== undefined && opts.body !== null) {
    if (opts.body instanceof FormData) {
      body = opts.body;
    } else {
      headers["Content-Type"] = headers["Content-Type"] ?? "application/json";
      body = JSON.stringify(opts.body);
    }
  }

  if (!opts.skipAuth && accessToken) {
    headers.Authorization = `Bearer ${accessToken}`;
  }

  let res: Response;
  try {
    res = await fetch(url, {
      ...opts,
      headers,
      body,
    });
  } catch {
    const error: ApiError = {
      status: 0,
      code: "network_error",
      message: "No se pudo conectar con el servidor.",
    };
    throw error;
  }

  if (!res.ok) {
    const parsed = await parseBody(res);
    throw buildApiError(res.status, parsed);
  }

  return (await parseBody(res)) as T;
}

const MUTATION_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

export async function request<T>(
  path: string,
  opts: RequestOptions = {},
): Promise<T> {
  const { skipGlobalLoader, ...fetchOpts } = opts;
  const method = (fetchOpts.method ?? "GET").toUpperCase();
  const shouldTrackLoader = !skipGlobalLoader && MUTATION_METHODS.has(method);
  const stopLoader = shouldTrackLoader
    ? useGlobalLoaderStore.getState().startLoading()
    : null;
  const token = fetchOpts.skipAuth ? null : getAccessToken();

  try {
    return await rawRequest<T>(path, fetchOpts, token);
  } catch (err) {
    if (
      isApiError(err) &&
      err.status === 401 &&
      !fetchOpts.skipAuth &&
      !fetchOpts.skipRefresh
    ) {
      const newAccess = await refreshOnce();
      if (newAccess) {
        return rawRequest<T>(path, fetchOpts, newAccess);
      }
      onUnauthorized();
    }
    throw err;
  } finally {
    stopLoader?.();
  }
}
