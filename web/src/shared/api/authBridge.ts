import { configureApiAuth, isSessionRejected } from "@/shared/api/client";
import { authApi } from "@/features/auth/api/authApi";
import { useAuthStore } from "@/features/auth/stores/auth";

let initialized = false;

export function initAuthBridge(): void {
  if (initialized) return;
  initialized = true;

  configureApiAuth({
    getAccessToken: () => useAuthStore.getState().access,

    refreshAccessToken: async () => {
      const refresh = useAuthStore.getState().refresh;
      if (!refresh) return null;
      try {
        const res = await authApi.refresh({ refresh });
        const store = useAuthStore.getState();
        if (res.refresh) {
          store.setTokens(res.access, res.refresh);
        } else {
          store.setAccessToken(res.access);
        }
        return res.access;
      } catch (err) {
        // The caller gets this error instead of the 401, so it can queue the
        // change when the connection was lost.
        if (!isSessionRejected(err)) throw err;
        useAuthStore.getState().clearAuth();
        return null;
      }
    },

    onUnauthorized: () => {
      useAuthStore.getState().clearAuth();
    },
  });
}
