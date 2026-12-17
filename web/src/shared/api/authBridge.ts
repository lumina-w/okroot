import { configureApiAuth } from "@/shared/api/client";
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
      } catch {
        useAuthStore.getState().clearAuth();
        return null;
      }
    },

    onUnauthorized: () => {
      useAuthStore.getState().clearAuth();
    },
  });
}
