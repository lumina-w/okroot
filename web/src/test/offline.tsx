import type { PropsWithChildren } from "react";
import { QueryClientProvider, type QueryClient } from "@tanstack/react-query";
import { http, HttpResponse } from "msw";

import { useAuthStore } from "@/features/auth/stores/auth";
import { mapUserProfileToUser } from "@/features/auth/mappers/userMapper";
import { createQueryClient } from "@/shared/sync/queryClient";
import { fakeProfile } from "@/test/mocks/handlers";
import { server } from "@/test/mocks/server";

export function signIn(id: string | number = fakeProfile.id): void {
  useAuthStore.getState().setSession({
    access: `access.${id}`,
    refresh: `refresh.${id}`,
    user: { ...mapUserProfileToUser(fakeProfile), id },
  });
}

/** Every request drops, while the browser still believes it is online. */
export function dropConnection(): void {
  server.use(http.all("*", () => HttpResponse.error()));
}

export function goOffline(): void {
  dropConnection();
  window.dispatchEvent(new Event("offline"));
}

/** Also restores the default request handlers. */
export function goOnline(): void {
  server.resetHandlers();
  window.dispatchEvent(new Event("online"));
}

/** The app's real query configuration, without waiting for retries. */
export function appWrapper(client: QueryClient = createQueryClient()) {
  client.setDefaultOptions({
    ...client.getDefaultOptions(),
    queries: { ...client.getDefaultOptions().queries, retryDelay: 1 },
  });
  return ({ children }: PropsWithChildren) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
}
