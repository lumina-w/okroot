import { request, apiRoutes, isApiError, unwrapData } from "@/shared/api";
import {
  mapDayLog,
  mapHealthLog,
  mapHealthWeek,
  mapMealEntry,
  mapWeekSummary,
  mealEntryToBackend,
  healthLogPayloadToBackend,
} from "@/features/diary/mappers/diaryMapper";
import type {
  CreateMealEntryPayload,
  DailyHealthLog,
  DailyHealthLogBackend,
  DayLog,
  DayLogBackend,
  HealthWeek,
  HealthWeekBackend,
  MealEntry,
  MealEntryBackend,
  SaveHealthLogPayload,
  UpdateMealEntryPayload,
  WeekSummary,
  WeekSummaryBackend,
} from "@/features/diary/types/diary";

export const diaryApi = {
  getDayLog(date: string): Promise<DayLog> {
    return request<unknown>(`${apiRoutes.diary.day}?date=${date}`).then((r) =>
      mapDayLog(unwrapData<DayLogBackend>(r)),
    );
  },

  createMealEntry(
    payload: CreateMealEntryPayload,
    idempotencyKey?: string,
  ): Promise<MealEntry> {
    const body = {
      ...mealEntryToBackend(payload),
      ...(idempotencyKey ? { idempotency_key: idempotencyKey } : {}),
    };
    return request<unknown>(apiRoutes.diary.entries, {
      method: "POST",
      body,
    }).then((r) => mapMealEntry(unwrapData<MealEntryBackend>(r)));
  },

  updateMealEntry(
    id: number,
    payload: UpdateMealEntryPayload,
  ): Promise<MealEntry> {
    return request<unknown>(apiRoutes.diary.entry(id), {
      method: "PATCH",
      body: mealEntryToBackend(payload),
    }).then((r) => mapMealEntry(unwrapData<MealEntryBackend>(r)));
  },

  deleteMealEntry(id: number): Promise<void> {
    return request<void>(apiRoutes.diary.entry(id), { method: "DELETE" });
  },

  getWeekSummary(): Promise<WeekSummary> {
    return request<unknown>(apiRoutes.diary.week).then((r) =>
      mapWeekSummary(unwrapData<WeekSummaryBackend>(r)),
    );
  },

  async getHealthLog(date: string): Promise<DailyHealthLog | null> {
    try {
      const response = await request<unknown>(
        `${apiRoutes.diary.health}?date=${date}`,
      );
      return mapHealthLog(unwrapData<DailyHealthLogBackend>(response));
    } catch (err) {
      if (isApiError(err) && err.status === 404) return null;
      throw err;
    }
  },

  getHealthWeek(): Promise<HealthWeek> {
    return request<unknown>(apiRoutes.diary.healthWeek).then((r) =>
      mapHealthWeek(unwrapData<HealthWeekBackend>(r)),
    );
  },

  saveHealthLog(payload: SaveHealthLogPayload): Promise<DailyHealthLog> {
    return request<unknown>(apiRoutes.diary.health, {
      method: "POST",
      body: healthLogPayloadToBackend(payload),
    }).then((r) => mapHealthLog(unwrapData<DailyHealthLogBackend>(r)));
  },
};
