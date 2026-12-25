import { useCallback } from "react";
import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from "@tanstack/react-query";

import { diaryApi } from "@/features/diary/api/diaryApi";
import { saveHealthLogToCache } from "@/shared/db/db";
import { todayIsoDate } from "@/features/diary/mappers/diaryMapper";
import type { ApiError } from "@/shared/types/http";
import type {
  DailyHealthLog,
  HealthWeek,
  SaveHealthLogPayload,
} from "@/features/diary/types/diary";

export interface UseHealthLogResult {
  date: string;
  log: DailyHealthLog | null | undefined;
  isLoading: boolean;
  error: ApiError | null;
  save: (payload: SaveHealthLogPayload) => Promise<DailyHealthLog>;
  isSaving: boolean;
  week: DailyHealthLog[];
  avgGlucose: number | null;
  weekQuery: UseQueryResult<HealthWeek, ApiError>;
  logQuery: UseQueryResult<DailyHealthLog | null, ApiError>;
  saveMutation: UseMutationResult<
    DailyHealthLog,
    ApiError,
    SaveHealthLogPayload
  >;
}

export function useHealthLog(dateInput?: string): UseHealthLogResult {
  const date = dateInput ?? todayIsoDate();
  const queryClient = useQueryClient();
  const logKey = ["health", "log", date] as const;
  const weekKey = ["health", "week"] as const;

  const logQuery = useQuery<DailyHealthLog | null, ApiError>({
    queryKey: logKey,
    queryFn: () => diaryApi.getHealthLog(date),
    staleTime: 30 * 1000,
  });

  const weekQuery = useQuery<HealthWeek, ApiError>({
    queryKey: weekKey,
    queryFn: () => diaryApi.getHealthWeek(),
    staleTime: 60 * 1000,
  });

  const saveMutation = useMutation<
    DailyHealthLog,
    ApiError,
    SaveHealthLogPayload
  >({
    mutationFn: (payload) => diaryApi.saveHealthLog({ date, ...payload }),
    onSuccess: (log) => {
      void saveHealthLogToCache(log).catch(() => {});
      // Keyed by the saved date: the selected one may have changed meanwhile.
      const savedKey = ["health", "log", log.date];
      queryClient.setQueryData(savedKey, log);
      queryClient.invalidateQueries({ queryKey: savedKey });
      queryClient.invalidateQueries({ queryKey: weekKey });
    },
  });

  const save = useCallback(
    (payload: SaveHealthLogPayload) => saveMutation.mutateAsync(payload),
    [saveMutation],
  );

  return {
    date,
    log: logQuery.data,
    isLoading: logQuery.isLoading,
    error: logQuery.error ?? saveMutation.error ?? null,
    save,
    isSaving: saveMutation.isPending,
    week: weekQuery.data?.days ?? [],
    avgGlucose: weekQuery.data?.avgGlucose ?? null,
    logQuery,
    weekQuery,
    saveMutation,
  };
}
