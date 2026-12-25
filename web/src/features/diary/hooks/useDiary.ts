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
  deleteMealFromCache,
  saveMealToCache,
  savePendingOp,
} from "@/shared/db/db";
import {
  mealEntryToBackend,
  todayIsoDate,
} from "@/features/diary/mappers/diaryMapper";
import { connectivityManager } from "@/shared/connectivity/connectivity";
import type { ApiError } from "@/shared/types/http";
import type {
  CreateMealEntryPayload,
  DayLog,
  MealEntry,
  UpdateMealEntryPayload,
  WeekSummary,
} from "@/features/diary/types/diary";

const newIdempotencyKey = (): string =>
  typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;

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
  const dayKey = ["diary", "day", date] as const;

  const dayQuery = useQuery<DayLog, ApiError>({
    queryKey: dayKey,
    queryFn: () => diaryApi.getDayLog(date),
    staleTime: 30 * 1000,
  });

  const createMutation = useMutation<
    MealEntry,
    ApiError,
    CreateMealEntryPayload
  >({
    mutationFn: async (payload) => {
      const fullPayload: CreateMealEntryPayload = { date, ...payload };
      const idem = newIdempotencyKey();

      if (!connectivityManager.isOnline()) {
        await savePendingOp({
          idempotencyKey: idem,
          type: "meal",
          endpoint: "/diary/entries/",
          payload: mealEntryToBackend(fullPayload),
        });
        const optimistic: MealEntry = {
          id: -Date.now(),
          date: fullPayload.date ?? todayIsoDate(),
          mealType: fullPayload.mealType,
          foodName: fullPayload.foodName,
          estimatedCalories: fullPayload.estimatedCalories ?? null,
          proteinG: fullPayload.proteinG ?? null,
          carbsG: fullPayload.carbsG ?? null,
          fatG: fullPayload.fatG ?? null,
          fiberG: fullPayload.fiberG ?? null,
          recipe: fullPayload.recipe ?? null,
          notes: fullPayload.notes ?? null,
          idempotencyKey: idem,
          syncedAt: null,
        };
        return optimistic;
      }

      try {
        return await diaryApi.createMealEntry(fullPayload, idem);
      } catch (err) {
        if (isApiError(err) && err.status === 0) {
          await savePendingOp({
            idempotencyKey: idem,
            type: "meal",
            endpoint: "/diary/entries/",
            payload: mealEntryToBackend(fullPayload),
          });
        }
        throw err;
      }
    },
    onSuccess: (entry) => {
      void saveMealToCache(entry).catch(() => {});
      queryClient.invalidateQueries({ queryKey: dayKey });
      queryClient.invalidateQueries({ queryKey: ["diary", "week"] });
    },
  });

  const updateMutation = useMutation<
    MealEntry,
    ApiError,
    { id: number; payload: UpdateMealEntryPayload }
  >({
    mutationFn: ({ id, payload }) => diaryApi.updateMealEntry(id, payload),
    onSuccess: (entry) => {
      void saveMealToCache(entry).catch(() => {});
      queryClient.invalidateQueries({ queryKey: dayKey });
      queryClient.invalidateQueries({ queryKey: ["diary", "week"] });
    },
  });

  const deleteMutation = useMutation<void, ApiError, number>({
    mutationFn: (id) => diaryApi.deleteMealEntry(id),
    onSuccess: (_void, id) => {
      void deleteMealFromCache(id).catch(() => {});
      queryClient.invalidateQueries({ queryKey: dayKey });
      queryClient.invalidateQueries({ queryKey: ["diary", "week"] });
    },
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
