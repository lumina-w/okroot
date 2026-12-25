import {
  mapHealthLog,
  mapMealEntry,
} from "@/features/diary/mappers/diaryMapper";
import type {
  DailyHealthLogBackend,
  MealEntryBackend,
} from "@/features/diary/types/diary";
import {
  currentAccountId,
  deleteMealFromCache,
  saveHealthDayToCache,
  saveMealToCache,
} from "@/shared/db/db";
import type { BatchSyncItem } from "@/shared/sync/syncApi";
import type { PendingOp } from "@/shared/types/sync";

/**
 * Keeps the offline copy of the diary right after a sync: once an op is synced
 * it stops being drawn from the queue, and the refetch that follows may fail.
 */
export async function cacheSyncedResult(
  op: PendingOp,
  result: BatchSyncItem["result"],
): Promise<void> {
  if (!result || op.accountId !== currentAccountId()) return;
  if (op.type === "meal") {
    if (result.deleted) {
      if (typeof result.id === "number") await deleteMealFromCache(result.id);
    } else if ("food_name" in result) {
      await saveMealToCache(
        mapMealEntry(result as unknown as MealEntryBackend),
      );
    }
  } else if (op.type === "health" && "date" in result) {
    const log = mapHealthLog(result as unknown as DailyHealthLogBackend);
    await saveHealthDayToCache(log.date, log);
  }
}
