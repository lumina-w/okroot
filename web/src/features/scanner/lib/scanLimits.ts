import { isApiError } from "@/shared/api";

/**
 * Tells the monthly quota 429 apart from the hourly throttle. The quota body
 * has an `error` text, which the API client turns into its own code; the
 * throttle body only has `detail`, which leaves the generic `rate_limited`.
 */
export function isMonthlyQuotaError(err: unknown): boolean {
  return isApiError(err) && err.status === 429 && err.code !== "rate_limited";
}
