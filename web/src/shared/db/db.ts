import Dexie, { type Table } from "dexie";

import type { ScanEntry } from "@/features/scanner/types/scanner";
import type { DailyHealthLog, MealEntry } from "@/features/diary/types/diary";
import type { Recipe, RecipeFavorite } from "@/features/recipes/types/recipes";
import type { ShoppingItem } from "@/features/shopping/types/shopping";
import type { PendingOp, SyncOpStatus, SyncOpType } from "@/shared/types/sync";
import { useAuthStore } from "@/features/auth/stores/auth";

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

/** Facts about the cache itself: its owner, and which days were downloaded. */
export interface CacheMeta {
  key: string;
  value: string;
}

export interface CachedShoppingList {
  key: string;
  items: ShoppingItem[];
}

export interface CachedMarket {
  key: string;
  data: unknown;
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
  market_cache!: Table<CachedMarket, string>;
  cache_meta!: Table<CacheMeta, string>;
  shopping_cache!: Table<CachedShoppingList, string>;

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
    this.version(6).stores({
      market_cache: "key",
      cache_meta: "key",
      shopping_cache: "key",
    });
  }
}

export const db = new RootDatabase();

/* ── Cache ownership ────────────────────────────────────────── */

const OWNER_KEY = "account";

/** Signed-in user, as stored on queued ops and on the cache. */
export function currentAccountId(): string | null {
  const id = useAuthStore.getState().user?.id;
  return id == null ? null : String(id);
}

const cacheTables = () => [
  db.scans,
  db.meals,
  db.healthLogs,
  db.recipes,
  db.favorites,
  db.shopping_items,
  db.market_cache,
  db.shopping_cache,
  db.cache_meta,
];

/**
 * An expired session signs out without the logout cleanup, so the cache may
 * still hold someone else's data. Every reader and writer goes through here:
 * a cache owned by another account is emptied first.
 */
async function claimCache(): Promise<void> {
  const account = currentAccountId();
  if (account === null) return;
  if ((await db.cache_meta.get(OWNER_KEY))?.value === account) return;
  await db.transaction("rw", cacheTables(), async () => {
    if ((await db.cache_meta.get(OWNER_KEY))?.value === account) return;
    await Promise.all(cacheTables().map((table) => table.clear()));
    await db.cache_meta.put({ key: OWNER_KEY, value: account });
  });
}

/* ── Read caches ────────────────────────────────────────────── */

export async function saveScanToCache(entry: ScanEntry): Promise<void> {
  await claimCache();
  await db.scans.put({ ...entry, cached_at: new Date().toISOString() });
}

export async function saveScansToCache(entries: ScanEntry[]): Promise<void> {
  await claimCache();
  const now = new Date().toISOString();
  await db.scans.bulkPut(entries.map((e) => ({ ...e, cached_at: now })));
}

export async function deleteScanFromCache(id: number | string): Promise<void> {
  await db.scans.delete(id);
}

export async function listCachedScans(limit = 50): Promise<CachedScan[]> {
  await claimCache();
  return db.scans.orderBy("scanned_at").reverse().limit(limit).toArray();
}

/** The id may come from the URL, as text. */
export async function getCachedScan(
  id: number | string,
): Promise<CachedScan | undefined> {
  await claimCache();
  return (await db.scans.get(id)) ?? (await db.scans.get(Number(id)));
}

export async function clearScanCache(): Promise<void> {
  await db.scans.clear();
}

export async function saveMealToCache(entry: MealEntry): Promise<void> {
  await claimCache();
  await db.meals.put({ ...entry, cached_at: new Date().toISOString() });
}

export async function deleteMealFromCache(id: number): Promise<void> {
  await db.meals.delete(id);
}

export async function listCachedMealsForDate(
  date: string,
): Promise<CachedMeal[]> {
  await claimCache();
  return db.meals.where("date").equals(date).toArray();
}

export async function saveHealthLogToCache(log: DailyHealthLog): Promise<void> {
  await claimCache();
  await db.healthLogs.put({ ...log, cached_at: new Date().toISOString() });
}

export async function getCachedHealthLogForDate(
  date: string,
): Promise<CachedHealthLog | undefined> {
  await claimCache();
  return db.healthLogs.where("date").equals(date).first();
}

type CachedDay = "meals" | "health";
const dayMarker = (kind: CachedDay, date: string) => `${kind}:${date}`;

/** True when the whole day was downloaded, so no rows really means no data. */
export async function isDayCached(
  kind: CachedDay,
  date: string,
): Promise<boolean> {
  await claimCache();
  return (await db.cache_meta.get(dayMarker(kind, date))) !== undefined;
}

/** Replaces the cached meals of a day with what the server returned. */
export async function saveDayMealsToCache(
  date: string,
  meals: MealEntry[],
): Promise<void> {
  await claimCache();
  const now = new Date().toISOString();
  await db.transaction("rw", db.meals, db.cache_meta, async () => {
    await db.meals.where("date").equals(date).delete();
    await db.meals.bulkPut(meals.map((m) => ({ ...m, cached_at: now })));
    await db.cache_meta.put({ key: dayMarker("meals", date), value: now });
  });
}

/** Same for the health log; null records that the day has none. */
export async function saveHealthDayToCache(
  date: string,
  log: DailyHealthLog | null,
): Promise<void> {
  await claimCache();
  const now = new Date().toISOString();
  await db.transaction("rw", db.healthLogs, db.cache_meta, async () => {
    await db.healthLogs.where("date").equals(date).delete();
    if (log) await db.healthLogs.put({ ...log, cached_at: now });
    await db.cache_meta.put({ key: dayMarker("health", date), value: now });
  });
}

/** Earlier versions cached unsynced meals under a negative, temporary id. */
export async function purgeTemporaryRows(): Promise<void> {
  await db.meals.where("id").below(0).delete();
}

/** `T` is what the caller stored under that key; nothing checks it. */
export async function getCachedMarket<T>(key: string): Promise<T | undefined> {
  await claimCache();
  return (await db.market_cache.get(key))?.data as T | undefined;
}

export async function saveMarketToCache<T>(
  key: string,
  data: T,
): Promise<void> {
  await claimCache();
  await db.market_cache.put({
    key,
    data,
    cached_at: new Date().toISOString(),
  });
}

export async function saveRecipesToCache(recipes: Recipe[]): Promise<void> {
  await claimCache();
  const now = new Date().toISOString();
  await db.recipes.bulkPut(recipes.map((r) => ({ ...r, cached_at: now })));
}

export async function saveRecipeToCache(recipe: Recipe): Promise<void> {
  await claimCache();
  await db.recipes.put({ ...recipe, cached_at: new Date().toISOString() });
}

export async function getCachedRecipe(
  id: number,
): Promise<CachedRecipe | undefined> {
  await claimCache();
  return db.recipes.get(id);
}

const SHOPPING_LIST_KEY = "items";

/** The last shopping list downloaded, in the server's order. */
export async function getCachedShoppingList(): Promise<
  ShoppingItem[] | undefined
> {
  await claimCache();
  return (await db.shopping_cache.get(SHOPPING_LIST_KEY))?.items;
}

export async function saveShoppingListToCache(
  items: ShoppingItem[],
): Promise<void> {
  await claimCache();
  await db.shopping_cache.put({ key: SHOPPING_LIST_KEY, items });
}

/* ── Pending ops queue (offline sync) ───────────────────────── */

export type NewPendingOp = Omit<
  PendingOp,
  "id" | "createdAt" | "status" | "retryCount"
> &
  Partial<Pick<PendingOp, "status" | "retryCount">>;

function toPendingRow(op: NewPendingOp): PendingOp {
  return {
    accountId: op.accountId ?? currentAccountId(),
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

const isMine = (op: PendingOp): boolean =>
  (op.accountId ?? null) === currentAccountId();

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

const byAge = (a: PendingOp, b: PendingOp): number =>
  a.createdAt.getTime() - b.createdAt.getTime() || (a.id ?? 0) - (b.id ?? 0);

/** The signed-in account's ops, oldest first. */
export async function getPendingOps(
  status?: SyncOpStatus,
): Promise<PendingOp[]> {
  const ops = status
    ? await db.pending_ops.where("status").equals(status).toArray()
    : await db.pending_ops.toArray();
  return ops.filter(isMine).sort(byAge);
}

/** Ops of one type still waiting for the server, oldest first. */
export async function getQueuedOps(type: SyncOpType): Promise<PendingOp[]> {
  return (await getPendingOps("pending")).filter((op) => op.type === type);
}

export async function getPendingOp(id: number): Promise<PendingOp | undefined> {
  const op = await db.pending_ops.get(id);
  return op && isMine(op) ? op : undefined;
}

export async function countPendingOps(status: SyncOpStatus): Promise<number> {
  return db.pending_ops.where("status").equals(status).filter(isMine).count();
}

const opsBeingSent = new Set<number>();

/**
 * Reserves queued ops for a request and returns the ones that still exist. It
 * shares the table lock with the helpers below, which leave reserved ops
 * alone. Always pair it with {@link releaseOps}.
 */
export async function reserveOps(ids: number[]): Promise<PendingOp[]> {
  return db.transaction("rw", db.pending_ops, async () => {
    const ops = (await db.pending_ops.bulkGet(ids)).filter(
      (op): op is PendingOp => op?.status === "pending",
    );
    for (const op of ops) if (op.id !== undefined) opsBeingSent.add(op.id);
    return ops;
  });
}

export function releaseOps(ids: number[]): void {
  for (const id of ids) opsBeingSent.delete(id);
}

const unsentOps = (
  type: SyncOpType,
  isSameTarget: (op: PendingOp) => boolean,
) =>
  db.pending_ops
    .where("status")
    .anyOf("pending", "failed")
    .filter(
      (op) =>
        op.type === type &&
        op.id !== undefined &&
        !opsBeingSent.has(op.id) &&
        isMine(op) &&
        isSameTarget(op),
    );

/**
 * Queues `next` in place of the waiting ops of the same type for which
 * `isSameTarget` is true, in one transaction. An op being sent right now is
 * kept and `next` runs after it, so the last change always wins. Rejected ops
 * of the target are dropped too: retrying one would undo the newer change.
 *
 * Pass a function to build `next` from the waiting ops it replaces, e.g. to
 * keep the fields that only they change. Returns the new op's id.
 */
export async function replacePendingOp(
  type: SyncOpType,
  isSameTarget: (op: PendingOp) => boolean,
  next: NewPendingOp | ((replaced: PendingOp[]) => NewPendingOp),
): Promise<number> {
  return db.transaction("rw", db.pending_ops, async () => {
    const superseded = await unsentOps(type, isSameTarget).toArray();
    await unsentOps(type, isSameTarget).delete();
    const op =
      typeof next === "function"
        ? next(superseded.filter((o) => o.status === "pending").sort(byAge))
        : next;
    return (await db.pending_ops.add(toPendingRow(op))) as number;
  });
}

/** Drops the waiting and rejected ops a change already saved made obsolete. */
export async function dropPendingOps(
  type: SyncOpType,
  isSameTarget: (op: PendingOp) => boolean,
): Promise<void> {
  await unsentOps(type, isSameTarget).delete();
}

/** Puts the rejected ops back in the queue with a fresh set of attempts. */
export async function requeueFailedOps(): Promise<void> {
  await db.pending_ops
    .where("status")
    .equals("failed")
    .filter(isMine)
    .modify({ status: "pending", retryCount: 0, error: null });
}

export async function deleteFailedOps(): Promise<void> {
  await db.pending_ops
    .where("status")
    .equals("failed")
    .filter(isMine)
    .delete();
}

/**
 * Ops queued before `accountId` existed belong to whoever was signed in when
 * the app was updated. Call once at startup, before anyone else can sign in:
 * without a session their owner is unknown, and they are never sent.
 */
export async function adoptUnownedOps(): Promise<void> {
  const accountId = currentAccountId() ?? "unknown";
  await db.pending_ops
    .filter((op) => op.accountId === undefined)
    .modify({ accountId });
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
  await Promise.all(
    [...cacheTables(), db.pending_ops].map((table) => table.clear()),
  );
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
