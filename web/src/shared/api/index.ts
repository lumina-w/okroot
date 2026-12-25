export {
  request,
  configureApiAuth,
  apiErrorDetail,
  isApiError,
  isSessionRejected,
  unwrapData,
  API_BASE_URL,
  apiRoutes,
  decodeJWT,
  isTokenExpired,
  tokenExpiresAtMs,
  tokenUserId,
  normalizeError,
} from "@/shared/api/client";
export type { JWTPayload, NormalizedError } from "@/shared/api/client";

export { initAuthBridge } from "@/shared/api/authBridge";
export { formatApiError } from "@/shared/api/errorMessage";
