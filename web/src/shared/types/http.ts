/* ── HTTP / API errors (cross-cutting) ───────────────────────── */

export type ApiErrorCode =
  | "bad_request"
  | "unauthorized"
  | "forbidden"
  | "not_found"
  | "rate_limited"
  | "server_error"
  | "network_error"
  | "validation_error"
  | "unknown_error"
  | "unknown";

export interface ApiError {
  status: number;
  code: ApiErrorCode | string;
  message: string;
  /** Field-level validation errors, e.g. { email: ['Already in use'] } */
  fields?: Record<string, string[]>;
  /** Single offending field name from normalized backend envelope. */
  field?: string;
}
