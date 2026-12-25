import { useCallback } from "react";
import { useQueryClient } from "@tanstack/react-query";

import { authApi } from "@/features/auth/api/authApi";
import { ME_QUERY_KEY } from "@/features/auth/hooks/useAuth";
import { useAuthStore } from "@/features/auth/stores/auth";

/** Reload the profile into the store and the `/auth/me/` cache. */
export function useRefreshUser(): () => Promise<void> {
  const queryClient = useQueryClient();
  return useCallback(async () => {
    if (!useAuthStore.getState().access) return;
    const user = await authApi.me();
    // The session may have ended while the request was in flight.
    if (!useAuthStore.getState().access) return;
    useAuthStore.getState().setUser(user);
    queryClient.setQueryData(ME_QUERY_KEY, user);
  }, [queryClient]);
}
