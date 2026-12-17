import { useCallback } from "react";
import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from "@tanstack/react-query";

import { isApiError } from "@/shared/api";
import { insightsApi } from "@/features/insights/api/insightsApi";
import { useAuthStore } from "@/features/auth/stores/auth";
import type { ApiError } from "@/shared/types/http";
import type {
  GlycemicSummary,
  Streak,
  WaterLog,
  WeeklySummary,
} from "@/features/insights/types/insights";

export interface UseInsightsResult {
  weekly: WeeklySummary | undefined;
  streak: Streak | undefined;
  glycemic: GlycemicSummary | undefined;
  water: WaterLog | undefined;
  updateWater: (glasses: number) => Promise<WaterLog>;
  isUpdatingWater: boolean;
  isLoading: boolean;
  error: ApiError | null;
  glycemicForbidden: boolean;
  weeklyQuery: UseQueryResult<WeeklySummary, ApiError>;
  streakQuery: UseQueryResult<Streak, ApiError>;
  glycemicQuery: UseQueryResult<GlycemicSummary, ApiError>;
  waterQuery: UseQueryResult<WaterLog, ApiError>;
  waterMutation: UseMutationResult<WaterLog, ApiError, number>;
}

export function useInsights(weekAnchor?: string): UseInsightsResult {
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const isDiabetica = Boolean(user?.isDiabetica);

  const weeklyQuery = useQuery<WeeklySummary, ApiError>({
    queryKey: ["insights", "weekly", weekAnchor ?? null],
    queryFn: () => insightsApi.getWeekly(weekAnchor),
    staleTime: 60 * 1000,
  });

  const streakQuery = useQuery<Streak, ApiError>({
    queryKey: ["insights", "streak"],
    queryFn: () => insightsApi.getStreak(),
    staleTime: 60 * 1000,
  });

  const glycemicQuery = useQuery<GlycemicSummary, ApiError>({
    queryKey: ["insights", "glycemic", weekAnchor ?? null],
    queryFn: () => insightsApi.getGlycemic(weekAnchor),
    enabled: isDiabetica,
    staleTime: 60 * 1000,
    retry: (failureCount, err) => {
      if (isApiError(err) && (err.status === 403 || err.status === 401))
        return false;
      return failureCount < 1;
    },
  });

  const waterQuery = useQuery<WaterLog, ApiError>({
    queryKey: ["insights", "water"],
    queryFn: () => insightsApi.getWaterLog(),
    staleTime: 30 * 1000,
  });

  const waterMutation = useMutation<WaterLog, ApiError, number>({
    mutationFn: (glasses) => insightsApi.updateWaterLog(glasses),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["insights", "water"] });
    },
  });

  const updateWater = useCallback(
    (glasses: number) => waterMutation.mutateAsync(glasses),
    [waterMutation],
  );

  const glycemicErr = glycemicQuery.error;
  const glycemicForbidden = Boolean(
    glycemicErr && isApiError(glycemicErr) && glycemicErr.status === 403,
  );

  return {
    weekly: weeklyQuery.data,
    streak: streakQuery.data,
    glycemic: glycemicQuery.data,
    water: waterQuery.data,
    updateWater,
    isUpdatingWater: waterMutation.isPending,
    isLoading:
      weeklyQuery.isLoading ||
      streakQuery.isLoading ||
      (isDiabetica && glycemicQuery.isLoading) ||
      waterQuery.isLoading,
    error:
      weeklyQuery.error ??
      streakQuery.error ??
      waterQuery.error ??
      (glycemicForbidden ? null : (glycemicQuery.error ?? null)),
    glycemicForbidden,
    weeklyQuery,
    streakQuery,
    glycemicQuery,
    waterQuery,
    waterMutation,
  };
}
