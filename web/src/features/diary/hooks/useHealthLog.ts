import { useCallback } from "react";
import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from "@tanstack/react-query";

import { diaryApi } from "@/features/diary/api/diaryApi";
import {
  applyPendingHealth,
  patchHealthLog,
} from "@/features/diary/lib/pendingDiary";
import {
  dropPendingOps,
  generateIdempotencyKey,
  getCachedHealthLogForDate,
  getQueuedOps,
  isDayCached,
  replacePendingOp,
  saveHealthDayToCache,
} from "@/shared/db/db";
import {
  healthLogPayloadToBackend,
  todayIsoDate,
} from "@/features/diary/mappers/diaryMapper";
import { isNetworkError, sendOrQueue } from "@/shared/sync/sendOrQueue";
import { syncService } from "@/shared/sync/syncService";
import type { ApiError } from "@/shared/types/http";
import type { PendingOp } from "@/shared/types/sync";
import type {
  DailyHealthLog,
  HealthWeek,
  SaveHealthLogPayload,
} from "@/features/diary/types/diary";

/**
 * Null means the day has no log. When that is not known (offline, and the day
 * was never downloaded) the network error stands, so the form stays closed.
 */
async function loadHealthLog(date: string): Promise<DailyHealthLog | null> {
  let log: DailyHealthLog | null;
  try {
    log = await diaryApi.getHealthLog(date);
    await saveHealthDayToCache(date, log).catch(() => {});
  } catch (err) {
    if (!isNetworkError(err)) throw err;
    const cached = await getCachedHealthLogForDate(date).catch(() => undefined);
    const known =
      cached !== undefined ||
      (await isDayCached("health", date).catch(() => false));
    if (!known) throw err;
    log = cached ?? null;
  }
  const ops = await getQueuedOps("health").catch(() => []);
  return applyPendingHealth(log, date, ops);
}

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
    queryFn: () => loadHealthLog(date),
    staleTime: 30 * 1000,
    // What is on screen may be the device copy, however recent.
    refetchOnReconnect: "always",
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
    mutationFn: async (payload) => {
      const day = payload.date ?? date;
      const fullPayload = { ...payload, date: day };
      const sameDay = (op: PendingOp) => op.payload.date === day;
      // Sent directly, it would be overwritten by an older queued save.
      const queueOnly = (await getQueuedOps("health").catch(() => [])).some(
        sameDay,
      );
      const log = await sendOrQueue({
        queueOnly,
        send: async () => {
          const saved = await diaryApi.saveHealthLog(fullPayload);
          void saveHealthDayToCache(day, saved).catch(() => {});
          await dropPendingOps("health", sameDay).catch(() => {});
          return saved;
        },
        queue: async () => {
          const changes = healthLogPayloadToBackend(fullPayload);
          const id = await replacePendingOp("health", sameDay, (replaced) => ({
            idempotencyKey: generateIdempotencyKey(),
            type: "health",
            endpoint: "/diary/health/",
            payload: Object.assign(
              {},
              ...replaced.map((op) => op.payload),
              changes,
            ) as Record<string, unknown>,
          }));
          const shown = queryClient.getQueryData<DailyHealthLog | null>([
            "health",
            "log",
            day,
          ]);
          return patchHealthLog(shown ?? null, day, id, changes);
        },
      });
      if (queueOnly) void syncService.sync();
      return log;
    },
    onSuccess: (log) => {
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
