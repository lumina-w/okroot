import { useCallback } from "react";
import {
  useInfiniteQuery,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";

import { scannerApi } from "@/features/scanner/api/scannerApi";
import {
  deleteScanFromCache,
  listCachedScans,
  saveScansToCache,
} from "@/shared/db/db";
import { AVOID_FOODS_KEY } from "@/features/scanner/hooks/useAvoidFoods";
import { mapScanEntry } from "@/features/scanner/mappers/scannerMapper";
import type { ApiError } from "@/shared/types/http";
import type {
  ScanHistoryResponse,
  ScanResultDomain,
} from "@/features/scanner/types/scanner";

const HISTORY_KEY = ["scans", "history"] as const;

export interface UseScanHistoryResult {
  scans: ScanResultDomain[];
  isLoading: boolean;
  isError: boolean;
  error: ApiError | null;
  remove: (id: number | string) => Promise<void>;
  isRemoving: boolean;
  refetch: () => void;
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  loadMore: () => void;
}

export function useScanHistory(): UseScanHistoryResult {
  const queryClient = useQueryClient();

  const query = useInfiniteQuery<ScanHistoryResponse, ApiError>({
    queryKey: HISTORY_KEY,
    initialPageParam: 1,
    queryFn: async ({ pageParam }) => {
      const page = pageParam as number;
      try {
        const res = await scannerApi.listScans(page);
        void saveScansToCache(res.results).catch(() => {});
        return res;
      } catch (err) {
        // Offline / server error on the first page → serve the local cache if we have it.
        if (page === 1) {
          const cached = await listCachedScans().catch(() => []);
          if (cached.length > 0) {
            return { count: cached.length, next: null, previous: null, results: cached };
          }
        }
        throw err;
      }
    },
    getNextPageParam: (lastPage, allPages) =>
      lastPage.next ? allPages.length + 1 : undefined,
    staleTime: 30 * 1000,
  });

  const removeMutation = useMutation<void, ApiError, number | string>({
    mutationFn: async (id) => {
      await scannerApi.deleteScan(id);
      await deleteScanFromCache(id).catch(() => {});
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: HISTORY_KEY });
      void queryClient.invalidateQueries({ queryKey: AVOID_FOODS_KEY });
    },
  });

  const remove = useCallback(
    (id: number | string) => removeMutation.mutateAsync(id),
    [removeMutation],
  );

  const loadMore = useCallback(() => {
    void query.fetchNextPage();
  }, [query]);

  return {
    scans: (query.data?.pages ?? []).flatMap((p) => p.results).map(mapScanEntry),
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error ?? null,
    remove,
    isRemoving: removeMutation.isPending,
    refetch: () => void query.refetch(),
    hasNextPage: Boolean(query.hasNextPage),
    isFetchingNextPage: query.isFetchingNextPage,
    loadMore,
  };
}
