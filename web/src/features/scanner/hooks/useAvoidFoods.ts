import { useCallback } from "react";
import {
  keepPreviousData,
  useInfiniteQuery,
  useQueryClient,
} from "@tanstack/react-query";

import { isApiError } from "@/shared/api";
import { connectivityManager } from "@/shared/connectivity/connectivity";
import { isNetworkError } from "@/shared/sync/sendOrQueue";
import { scannerApi } from "@/features/scanner/api/scannerApi";
import { mapScanEntry } from "@/features/scanner/mappers/scannerMapper";
import type { ApiError } from "@/shared/types/http";
import type {
  AvoidFoodsCounts,
  AvoidFoodsResponse,
  AvoidVerdict,
  ScanResultDomain,
} from "@/features/scanner/types/scanner";

/** Under ["scans"], so whatever refreshes the scans refreshes this too. */
export const AVOID_FOODS_KEY = ["scans", "avoid"] as const;

const isProRequired = (err: unknown): boolean =>
  isApiError(err) && err.code === "pro_required";

export interface UseAvoidFoodsOptions {
  verdict?: AvoidVerdict;
  search: string;
  /** False sends no request (free accounts). */
  enabled: boolean;
}

export interface UseAvoidFoodsResult {
  scans: ScanResultDomain[];
  /** Totals for the whole list, whatever the filter; unknown until loaded. */
  counts: AvoidFoodsCounts | undefined;
  isLoading: boolean;
  /** The server says this account is not Pro. */
  isProRequired: boolean;
  isOffline: boolean;
  error: ApiError | null;
  refetch: () => void;
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  loadMore: () => void;
}

export function useAvoidFoods({
  verdict,
  search,
  enabled,
}: UseAvoidFoodsOptions): UseAvoidFoodsResult {
  const queryClient = useQueryClient();

  const query = useInfiniteQuery<AvoidFoodsResponse, ApiError>({
    queryKey: [...AVOID_FOODS_KEY, { verdict: verdict ?? "all", search }],
    initialPageParam: 1,
    queryFn: async ({ pageParam }) => {
      try {
        return await scannerApi.listAvoidFoods({
          verdict,
          search,
          page: pageParam as number,
        });
      } catch (err) {
        // The plan this device remembers is out of date.
        if (isProRequired(err))
          void queryClient.invalidateQueries({ queryKey: ["subscription"] });
        throw err;
      }
    },
    getNextPageParam: (lastPage, allPages) =>
      lastPage.next ? allPages.length + 1 : undefined,
    enabled,
    staleTime: 30 * 1000,
    placeholderData: keepPreviousData,
    refetchOnReconnect: "always",
    retry: (failureCount, err) =>
      failureCount < 1 && !isProRequired(err) && connectivityManager.isOnline(),
  });

  const { fetchNextPage, refetch } = query;
  const pages = query.data?.pages ?? [];

  return {
    scans: pages.flatMap((page) => page.results).map(mapScanEntry),
    counts: pages[pages.length - 1]?.counts,
    isLoading: query.isLoading,
    isProRequired: isProRequired(query.error),
    isOffline: isNetworkError(query.error),
    error: query.error ?? null,
    refetch: useCallback(() => void refetch(), [refetch]),
    hasNextPage: query.hasNextPage,
    isFetchingNextPage: query.isFetchingNextPage,
    loadMore: useCallback(() => void fetchNextPage(), [fetchNextPage]),
  };
}
