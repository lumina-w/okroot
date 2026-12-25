import { useEffect, useRef } from "react";

import { authApi } from "@/features/auth/api/authApi";
import { isSessionRejected } from "@/shared/api";
import { tokenExpiresAtMs } from "@/shared/lib/jwtDecoder";
import { connectivityManager } from "@/shared/connectivity/connectivity";
import { useAuthStore } from "@/features/auth/stores/auth";

/** Refresh this many seconds before the access token expires. */
const REFRESH_BUFFER_SEC = Number(
  import.meta.env.VITE_TOKEN_REFRESH_BUFFER_SEC || 300,
);

/**
 * Proactively rotates the access token shortly before it expires (default 5 min
 * buffer). Reactive 401-driven refresh lives in the api fetch wrapper
 * (see lib/authBridge); this is the *scheduled* path so requests rarely race a
 * 401 in the first place.
 *
 * - Success → store updated with the new token pair.
 * - Refresh rejected by the server → session is cleared (refresh token expired / revoked).
 * - Offline → skip; the reconnect + reactive 401 path will refresh on demand.
 */
export function useTokenRefresh(): void {
  const access = useAuthStore((s) => s.access);
  const refresh = useAuthStore((s) => s.refresh);
  const clearAuth = useAuthStore((s) => s.clearAuth);

  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (!access || !refresh) return;

    const expiresAt = tokenExpiresAtMs(access);
    if (!expiresAt) return;

    const fireAt = expiresAt - REFRESH_BUFFER_SEC * 1000;
    const delay = Math.max(0, fireAt - Date.now());

    timerRef.current = setTimeout(() => {
      // Offline: don't burn the refresh token on a request that will fail.
      if (!connectivityManager.isOnline()) return;
      authApi
        .refresh({ refresh })
        .then((res) => {
          const store = useAuthStore.getState();
          if (res.refresh) {
            store.setTokens(res.access, res.refresh);
          } else {
            store.setAccessToken(res.access);
          }
        })
        .catch((err: unknown) => {
          if (isSessionRejected(err)) clearAuth();
        });
    }, delay);

    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [access, refresh, clearAuth]);
}
