import Dexie, { type Table } from "dexie";

import type { ScanEntry } from "@/features/scanner/types/scanner";
import type { DailyHealthLog, MealEntry } from "@/features/diary/types/diary";
import type { Recipe, RecipeFavorite } from "@/features/recipes/types/recipes";
import type { PendingOp, SyncOpStatus } from "@/shared/types/sync";

export interface CachedScan extends ScanEntry {
  cached_at: string;
}

export interface CachedMeal extends MealEntry {
  cached_at: string;
}

export interface CachedHealthLog extends DailyHealthLog {
  cached_at: string;
}

export interface CachedRecipe extends Recipe {
  cached_at: string;
}

export interface CachedFavorite extends RecipeFavorite {
  cached_at: string;
}

export class RootDatabase extends Dexie {
  scans!: Table<CachedScan, string | number>;
  meals!: Table<CachedMeal, number>;
  healthLogs!: Table<CachedHealthLog, number>;
  recipes!: Table<CachedRecipe, number>;
  favorites!: Table<CachedFavorite, number>;
  /**
   * Legacy offline-first shopping cache (unused since shopping moved to
   * server-state via useShoppingItems). Kept typed loosely so logout can
   * still wipe any stale rows from before that migration.
   */
  shopping_items!: Table<Record<string, unknown>, number>;
  pending_ops!: Table<PendingOp, number>;

  constructor() {
    super("root");
    this.version(1).stores({
      scans: "id, scanned_at, verdict",
    });
    this.version(2).stores({
      scans: "id, scanned_at, verdict",
      meals: "id, date, mealType",
      healthLogs: "id, date",
    });
    this.version(3).stores({
      scans: "id, scanned_at, verdict",
      meals: "id, date, mealType",
      healthLogs: "id, date",
      recipes: "id, mealType, isFavorited",
      favorites: "id, recipe",
    });
    this.version(4).stores({
      scans: "id, scanned_at, verdict",
      meals: "id, date, mealType",
      healthLogs: "id, date",
      recipes: "id, mealType, isFavorited",
      favorites: "id, recipe",
      pending_ops: "++id, idempotencyKey, status, type, [status+createdAt]",
    });
    this.version(5).stores({
      scans: "id, scanned_at, verdict",
      meals: "id, date, mealType",
      healthLogs: "id, date",
      recipes: "id, mealType, isFavorited",
      favorites: "id, recipe",
      shopping_items:
        "++id, category, bought, isRotative, rotationGroup, idempotencyKey, synced",
      pending_ops: "++id, idempotencyKey, status, type, [status+createdAt]",
    });
  }
}

export const db = new RootDatabase();

export async function saveScanToCache(entry: ScanEntry): Promise<void> {
  await db.scans.put({ ...entry, cached_at: new Date().toISOString() });
}

export async function saveScansToCache(entries: ScanEntry[]): Promise<void> {
  const now = new Date().toISOString();
  await db.scans.bulkPut(entries.map((e) => ({ ...e, cached_at: now })));
}

export async function deleteScanFromCache(id: number | string): Promise<void> {
  await db.scans.delete(id);
}

export async function listCachedScans(limit = 50): Promise<CachedScan[]> {
  return db.scans.orderBy("scanned_at").reverse().limit(limit).toArray();
}

export async function clearScanCache(): Promise<void> {
  await db.scans.clear();
}

export async function saveMealToCache(entry: MealEntry): Promise<void> {
  await db.meals.put({ ...entry, cached_at: new Date().toISOString() });
}

export async function deleteMealFromCache(id: number): Promise<void> {
  await db.meals.delete(id);
}

export async function listCachedMealsForDate(
  date: string,
): Promise<CachedMeal[]> {
  return db.meals.where("date").equals(date).toArray();
}

export async function saveHealthLogToCache(log: DailyHealthLog): Promise<void> {
  await db.healthLogs.put({ ...log, cached_at: new Date().toISOString() });
}

export async function getCachedHealthLogForDate(
  date: string,
): Promise<CachedHealthLog | undefined> {
  return db.healthLogs.where("date").equals(date).first();
}

export async function saveRecipesToCache(recipes: Recipe[]): Promise<void> {
  const now = new Date().toISOString();
  await db.recipes.bulkPut(recipes.map((r) => ({ ...r, cached_at: now })));
}

export async function saveRecipeToCache(recipe: Recipe): Promise<void> {
  await db.recipes.put({ ...recipe, cached_at: new Date().toISOString() });
}

export async function getCachedRecipe(
  id: number,
): Promise<CachedRecipe | undefined> {
  return db.recipes.get(id);
}

export async function saveFavoriteToCache(fav: RecipeFavorite): Promise<void> {
  await db.favorites.put({ ...fav, cached_at: new Date().toISOString() });
}

export async function removeFavoriteFromCache(recipeId: number): Promise<void> {
  await db.favorites.where("recipe").equals(recipeId).delete();
}

/* ── Pending ops queue (offline sync) ───────────────────────── */

type NewPendingOp = Omit<
  PendingOp,
  "id" | "createdAt" | "status" | "retryCount"
> &
  Partial<Pick<PendingOp, "status" | "retryCount">>;

function toPendingRow(op: NewPendingOp): PendingOp {
  return {
    idempotencyKey: op.idempotencyKey,
    type: op.type,
    endpoint: op.endpoint,
    payload: op.payload,
    status: op.status ?? "pending",
    retryCount: op.retryCount ?? 0,
    createdAt: new Date(),
    syncedAt: null,
    resultId: null,
    error: null,
  };
}

export async function savePendingOp(op: NewPendingOp): Promise<number> {
  return (await db.pending_ops.add(toPendingRow(op))) as number;
}

/** Queues several ops in one transaction: all of them or none. */
export async function savePendingOps(ops: NewPendingOp[]): Promise<void> {
  await db.pending_ops.bulkAdd(ops.map(toPendingRow));
}

export async function getPendingOpsByKeys(
  idempotencyKeys: string[],
): Promise<PendingOp[]> {
  return db.pending_ops
    .where("idempotencyKey")
    .anyOf(idempotencyKeys)
    .toArray();
}

export async function getPendingOps(
  status?: SyncOpStatus,
): Promise<PendingOp[]> {
  if (status) return db.pending_ops.where("status").equals(status).toArray();
  return db.pending_ops.toArray();
}

export async function countPendingOps(status: SyncOpStatus): Promise<number> {
  return db.pending_ops.where("status").equals(status).count();
}

export async function updatePendingOp(
  id: number,
  updates: Partial<PendingOp>,
): Promise<number> {
  return db.pending_ops.update(id, updates);
}

export async function deletePendingOp(idempotencyKey: string): Promise<number> {
  return db.pending_ops.where("idempotencyKey").equals(idempotencyKey).delete();
}

export async function clearPendingOps(): Promise<void> {
  await db.pending_ops.clear();
}

/**
 * Drop ops that synced more than `olderThanMinutes` ago. Keeps the queue from
 * growing unbounded while leaving recently-synced rows around long enough for
 * the UI to reflect them. Returns the number of rows removed.
 */
export async function clearOldSyncedOps(olderThanMinutes = 5): Promise<number> {
  const cutoff = Date.now() - olderThanMinutes * 60_000;
  const stale = await db.pending_ops.where("status").equals("synced").toArray();
  const ids = stale
    .filter((op) => {
      const at = op.syncedAt instanceof Date ? op.syncedAt.getTime() : 0;
      return at > 0 && at < cutoff;
    })
    .map((op) => op.id)
    .filter((id): id is number => typeof id === "number");
  if (ids.length > 0) await db.pending_ops.bulkDelete(ids);
  return ids.length;
}

/* ── Logout cleanup ─────────────────────────────────────────── */

/**
 * Wipe all user-specific cached data on logout. Clears the table rows but keeps
 * the database (and its schema) intact, so the next login starts from a clean
 * cache without an IndexedDB upgrade cycle.
 */
export async function clearUserData(): Promise<void> {
  await Promise.all([
    db.scans.clear(),
    db.meals.clear(),
    db.healthLogs.clear(),
    db.recipes.clear(),
    db.favorites.clear(),
    db.shopping_items.clear(),
    db.pending_ops.clear(),
  ]);
}

export type { Table };

/* ── Helpers ──────────────────────────────────────────────── */

export const generateIdempotencyKey = (): string => {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return crypto.randomUUID();
  }
  const rnd = (n: number) =>
    Array.from({ length: n }, () =>
      Math.floor(Math.random() * 16).toString(16),
    ).join("");
  const variant = (8 + Math.floor(Math.random() * 4)).toString(16);
  return `${rnd(8)}-${rnd(4)}-4${rnd(3)}-${variant}${rnd(3)}-${rnd(12)}`;
};
