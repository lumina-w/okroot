import { request, apiRoutes, unwrapData } from "@/shared/api";
import {
  mapFavoritesShoppingList,
  mapGlycemicSummary,
  mapStreak,
  mapWaterLog,
  mapWeeklySummary,
} from "@/features/insights/mappers/insightsMapper";
import type {
  FavoritesShoppingList,
  FavoritesShoppingListBackend,
  GlycemicSummary,
  GlycemicSummaryBackend,
  Streak,
  StreakBackend,
  WaterLog,
  WaterLogBackend,
  WeeklySummary,
  WeeklySummaryBackend,
} from "@/features/insights/types/insights";

export const insightsApi = {
  getWeekly(weekAnchor?: string): Promise<WeeklySummary> {
    const qs = weekAnchor ? `?week=${weekAnchor}` : "";
    return request<unknown>(
      `${apiRoutes.insights.weekly}${qs}`,
    ).then((response) =>
      mapWeeklySummary(unwrapData<WeeklySummaryBackend>(response)),
    );
  },

  getStreak(): Promise<Streak> {
    return request<unknown>(apiRoutes.insights.streak).then((response) =>
      mapStreak(unwrapData<StreakBackend>(response)),
    );
  },

  getGlycemic(weekAnchor?: string): Promise<GlycemicSummary> {
    const qs = weekAnchor ? `?week=${weekAnchor}` : "";
    return request<unknown>(
      `${apiRoutes.insights.glycemic}${qs}`,
    ).then((response) =>
      mapGlycemicSummary(unwrapData<GlycemicSummaryBackend>(response)),
    );
  },

  getWaterLog(): Promise<WaterLog> {
    return request<unknown>(apiRoutes.insights.water).then((response) =>
      mapWaterLog(unwrapData<WaterLogBackend>(response)),
    );
  },

  updateWaterLog(glasses: number): Promise<WaterLog> {
    const clamped = Math.max(0, Math.min(8, glasses));
    return request<unknown>(apiRoutes.insights.water, {
      method: "PATCH",
      body: { glasses: clamped },
    }).then((response) =>
      mapWaterLog(unwrapData<WaterLogBackend>(response)),
    );
  },

  getFavoritesShoppingList(): Promise<FavoritesShoppingList> {
    return request<FavoritesShoppingListBackend>(
      apiRoutes.insights.shoppingList,
    ).then(mapFavoritesShoppingList);
  },
};
