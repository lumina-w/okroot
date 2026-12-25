import { onlineManager, QueryClient } from "@tanstack/react-query";

import { connectivityManager } from "@/shared/connectivity/connectivity";

/**
 * `offlineFirst` runs every query and mutation even without a network. The
 * default mode pauses them, so the code that reads the local cache or queues
 * the change would never start.
 */
export function createQueryClient(): QueryClient {
  // React Query assumes it starts online. Opened without a network, it would
  // see no change when it comes back, and never refetch what is on screen.
  onlineManager.setOnline(connectivityManager.isOnline());

  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 1000 * 60,
        refetchOnWindowFocus: false,
        // Offline, a retry would wait for the network instead of showing the
        // error.
        retry: (failureCount) =>
          failureCount < 1 && connectivityManager.isOnline(),
        networkMode: "offlineFirst",
      },
      mutations: { networkMode: "offlineFirst" },
    },
  });
}
