import { useCallback } from "react";
import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from "@tanstack/react-query";

import { isApiError } from "@/shared/api";
import { diaryApi } from "@/features/diary/api/diaryApi";
import {
  applyPendingMeals,
  dayLogOf,
  editsMeal,
  mealFromCreateOp,
  patchMeal,
  targetsMeal,
  type MealRef,
} from "@/features/diary/lib/pendingDiary";
import {
  deleteMealFromCache,
  dropPendingOps,
  generateIdempotencyKey,
  getPendingOp,
  getQueuedOps,
  isDayCached,
  listCachedMealsForDate,
  replacePendingOp,
  saveDayMealsToCache,
  saveMealToCache,
  savePendingOp,
} from "@/shared/db/db";
import {
  mealEntryToBackend,
  todayIsoDate,
} from "@/features/diary/mappers/diaryMapper";
import { isNetworkError, sendOrQueue } from "@/shared/sync/sendOrQueue";
import { syncService } from "@/shared/sync/syncService";
import type { ApiError } from "@/shared/types/http";
import type { PendingOp } from "@/shared/types/sync";
import type {
  CreateMealEntryPayload,
  DayLog,
  MealEntry,
  UpdateMealEntryPayload,
  WeekSummary,
} from "@/features/diary/types/diary";

const ENTRIES_ENDPOINT = "/diary/entries/";
const DAY_KEY = ["diary", "day"] as const;

async function readDeviceDay(date: string): Promise<DayLog> {
  const [meals, complete] = await Promise.all([
    listCachedMealsForDate(date),
    isDayCached("meals", date),
  ]);
  return dayLogOf(
    date,
    meals.filter((m) => m.id > 0),
    complete ? {} : { incomplete: true },
  );
}

async function loadDay(date: string): Promise<DayLog> {
  let day: DayLog;
  try {
    day = await diaryApi.getDayLog(date);
    await saveDayMealsToCache(date, day.entries).catch(() => {});
  } catch (err) {
    if (!isNetworkError(err)) throw err;
    // Without IndexedDB there is nothing to show but the network error.
    day = await readDeviceDay(date).catch(() => {
      throw err;
    });
  }
  return applyPendingMeals(day, await getQueuedOps("meal").catch(() => []));
}

const mealGone = (): ApiError => ({
  status: 404,
  code: "not_found",
  message: "Esta comida cambió. Vuelve a abrirla desde el diario.",
});

/**
 * A meal still in the queue has a temporary id, and may have been synced while
 * its sheet was open: its create op, kept for a few minutes, tells which.
 */
async function resolveMeal(
  id: number,
  known: MealEntry | undefined,
): Promise<MealRef> {
  if (id > 0) return { backendId: id, key: known?.idempotencyKey };
  const create = await getPendingOp(-id);
  if (!create) throw mealGone();
  return {
    key: create.idempotencyKey,
    ...(create.status === "synced" && typeof create.resultId === "number"
      ? { backendId: create.resultId }
      : {}),
  };
}

const refPayload = ({ backendId, key }: MealRef) => ({
  ...(backendId !== undefined ? { backend_id: backendId } : {}),
  ...(key ? { entry_idempotency_key: key } : {}),
});

export interface DiaryTotals {
  calories: number;
  protein: string;
  carbs: string;
  fat: string;
  fiber: string;
}

export interface UseDiaryResult {
  date: string;
  dayLog: DayLog | undefined;
  entries: MealEntry[];
  totals: DiaryTotals;
  isLoading: boolean;
  isFetching: boolean;
  error: ApiError | null;
  dayQuery: UseQueryResult<DayLog, ApiError>;
  addMeal: (payload: CreateMealEntryPayload) => Promise<MealEntry>;
  updateMeal: (
    id: number,
    payload: UpdateMealEntryPayload,
  ) => Promise<MealEntry>;
  deleteMeal: (id: number) => Promise<void>;
  createMutation: UseMutationResult<
    MealEntry,
    ApiError,
    CreateMealEntryPayload
  >;
  updateMutation: UseMutationResult<
    MealEntry,
    ApiError,
    { id: number; payload: UpdateMealEntryPayload }
  >;
  deleteMutation: UseMutationResult<void, ApiError, number>;
  isAddingMeal: boolean;
  isUpdatingMeal: boolean;
  isDeletingMeal: boolean;
}

export function useDiary(dateInput?: string): UseDiaryResult {
  const date = dateInput ?? todayIsoDate();
  const queryClient = useQueryClient();
  const dayKey = [...DAY_KEY, date] as const;

  const dayQuery = useQuery<DayLog, ApiError>({
    queryKey: dayKey,
    queryFn: () => loadDay(date),
    staleTime: 30 * 1000,
    // What is on screen may be the device copy, however recent.
    refetchOnReconnect: "always",
  });

  const findMeal = (id: number): MealEntry | undefined =>
    queryClient
      .getQueriesData<DayLog>({ queryKey: DAY_KEY })
      .flatMap(([, day]) => day?.entries ?? [])
      .find((e) => e.id === id);

  /** Shows the queued changes at once; the refetch can be slow to give up. */
  const refreshDays = async () => {
    const ops = await getQueuedOps("meal").catch(() => []);
    queryClient.setQueriesData<DayLog>(
      { queryKey: DAY_KEY },
      (day) => day && applyPendingMeals(day, ops),
    );
    void queryClient.invalidateQueries({ queryKey: DAY_KEY });
    void queryClient.invalidateQueries({ queryKey: ["diary", "week"] });
  };

  const createMutation = useMutation<
    MealEntry,
    ApiError,
    CreateMealEntryPayload
  >({
    mutationFn: async (payload) => {
      const fullPayload = { ...payload, date: payload.date ?? date };
      const idempotencyKey = generateIdempotencyKey();
      return sendOrQueue({
        send: async () => {
          const entry = await diaryApi.createMealEntry(
            fullPayload,
            idempotencyKey,
          );
          void saveMealToCache(entry).catch(() => {});
          return entry;
        },
        queue: async () => {
          const op = {
            idempotencyKey,
            type: "meal" as const,
            endpoint: ENTRIES_ENDPOINT,
            payload: { op: "create", ...mealEntryToBackend(fullPayload) },
          };
          return mealFromCreateOp(await savePendingOp(op), op);
        },
      });
    },
    onSuccess: refreshDays,
  });

  const updateMutation = useMutation<
    MealEntry,
    ApiError,
    { id: number; payload: UpdateMealEntryPayload }
  >({
    mutationFn: async ({ id, payload }) => {
      const known = findMeal(id);
      const ref = await resolveMeal(id, known);
      const { backendId } = ref;
      const changes = mealEntryToBackend(payload);
      const sameMeal = (op: PendingOp) => editsMeal(op, ref);
      // Sent directly, this edit would be overwritten by an older queued one.
      const queueOnly =
        backendId === undefined ||
        (await getQueuedOps("meal").catch(() => [])).some((op) =>
          targetsMeal(op, ref),
        );
      const entry = await sendOrQueue({
        queueOnly,
        send: async () => {
          const saved = await diaryApi.updateMealEntry(
            backendId ?? id,
            payload,
          );
          void saveMealToCache(saved).catch(() => {});
          await dropPendingOps("meal", sameMeal).catch(() => {});
          return saved;
        },
        queue: async () => {
          await replacePendingOp("meal", sameMeal, (replaced) => ({
            idempotencyKey: generateIdempotencyKey(),
            type: "meal",
            endpoint: ENTRIES_ENDPOINT,
            payload: Object.assign(
              {},
              ...replaced.map((op) => op.payload),
              { op: "update", ...refPayload(ref) },
              changes,
            ) as Record<string, unknown>,
          }));
          return patchMeal(
            known ?? { id, date, mealType: "snack", foodName: "" },
            changes,
          );
        },
      });
      if (queueOnly) void syncService.sync();
      return entry;
    },
    onSuccess: refreshDays,
  });

  const deleteMutation = useMutation<void, ApiError, number>({
    mutationFn: async (id) => {
      const ref = await resolveMeal(id, findMeal(id));
      const { backendId } = ref;
      const sameMeal = (op: PendingOp) => targetsMeal(op, ref);
      const queueOnly = backendId === undefined;
      await sendOrQueue({
        queueOnly,
        send: async () => {
          try {
            await diaryApi.deleteMealEntry(backendId ?? id);
          } catch (err) {
            // Already deleted elsewhere: the outcome is the one asked for.
            if (!isApiError(err) || err.status !== 404) throw err;
          }
          void deleteMealFromCache(backendId ?? id).catch(() => {});
          await dropPendingOps("meal", sameMeal).catch(() => {});
        },
        // The delete is queued even when the create is dropped with it: that
        // create may have reached the server before its connection was lost.
        queue: async () => {
          await replacePendingOp("meal", sameMeal, {
            idempotencyKey: generateIdempotencyKey(),
            type: "meal",
            endpoint: ENTRIES_ENDPOINT,
            payload: { op: "delete", ...refPayload(ref) },
          });
        },
      });
      if (queueOnly) void syncService.sync();
    },
    onSuccess: refreshDays,
  });

  const addMeal = useCallback(
    (payload: CreateMealEntryPayload) => createMutation.mutateAsync(payload),
    [createMutation],
  );
  const updateMeal = useCallback(
    (id: number, payload: UpdateMealEntryPayload) =>
      updateMutation.mutateAsync({ id, payload }),
    [updateMutation],
  );
  const deleteMeal = useCallback(
    (id: number) => deleteMutation.mutateAsync(id),
    [deleteMutation],
  );

  const totals: DiaryTotals = {
    calories: dayQuery.data?.totalCalories ?? 0,
    protein: dayQuery.data?.totalProtein ?? "0",
    carbs: dayQuery.data?.totalCarbs ?? "0",
    fat: dayQuery.data?.totalFat ?? "0",
    fiber: dayQuery.data?.totalFiber ?? "0",
  };

  return {
    date,
    dayLog: dayQuery.data,
    entries: dayQuery.data?.entries ?? [],
    totals,
    isLoading: dayQuery.isLoading,
    isFetching: dayQuery.isFetching,
    error:
      dayQuery.error ??
      createMutation.error ??
      updateMutation.error ??
      deleteMutation.error ??
      null,
    dayQuery,
    addMeal,
    updateMeal,
    deleteMeal,
    createMutation,
    updateMutation,
    deleteMutation,
    isAddingMeal: createMutation.isPending,
    isUpdatingMeal: updateMutation.isPending,
    isDeletingMeal: deleteMutation.isPending,
  };
}

export function useDiaryWeek(): UseQueryResult<WeekSummary, ApiError> {
  return useQuery<WeekSummary, ApiError>({
    queryKey: ["diary", "week"],
    queryFn: () => diaryApi.getWeekSummary(),
    staleTime: 60 * 1000,
  });
}
