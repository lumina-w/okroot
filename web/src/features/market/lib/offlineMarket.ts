import { marketApi } from "@/features/market/api/marketApi";
import { updateMarketItemToBackend } from "@/features/market/mappers/marketMapper";
import type {
  BaseFood,
  Market,
  UpdateMarketItemPayload,
} from "@/features/market/types/market";
import { isApiError } from "@/shared/api";
import { connectivityManager } from "@/shared/connectivity/connectivity";
import {
  dropPendingOps,
  generateIdempotencyKey,
  getCachedMarket,
  getQueuedOps,
  replacePendingOp,
  saveMarketToCache,
} from "@/shared/db/db";
import { isNetworkError, sendOrQueue } from "@/shared/sync/sendOrQueue";
import { syncManager } from "@/shared/sync/SyncManager";
import type { PendingOp } from "@/shared/types/sync";

const MARKET = "market";
const BASE_FOODS = "base";

export type MarketChange =
  | { op: "update"; id: number; payload: UpdateMarketItemPayload }
  | { op: "delete"; id: number };

const isItem = (id: number) => (op: PendingOp) => op.payload.backend_id === id;

export function applyChange(market: Market, change: MarketChange): Market {
  return {
    ...market,
    items:
      change.op === "delete"
        ? market.items.filter((i) => i.id !== change.id)
        : market.items.map((i) =>
            i.id === change.id ? { ...i, ...change.payload } : i,
          ),
  };
}

function toChange({ payload }: PendingOp): MarketChange {
  const id = Number(payload.backend_id);
  if (payload.op === "delete") return { op: "delete", id };
  const fields: UpdateMarketItemPayload = {};
  if ("name" in payload) fields.name = payload.name as string;
  if ("quantity" in payload)
    fields.quantity = payload.quantity as number | null;
  if ("unit" in payload) fields.unit = payload.unit as string | null;
  if ("is_purchased" in payload) fields.bought = Boolean(payload.is_purchased);
  return { op: "update", id, payload: fields };
}

/** Draws the changes still waiting to sync over what the server returned. */
async function withQueuedChanges(market: Market): Promise<Market> {
  const ops = await getQueuedOps("market").catch(() => []);
  return ops.map(toChange).reduce(applyChange, market);
}

export async function saveMarket({
  fromCache: _fromCache,
  ...market
}: Market): Promise<void> {
  await saveMarketToCache<Market>(MARKET, market).catch(() => {});
}

export async function loadMarket(): Promise<Market> {
  let market: Market;
  try {
    market = await marketApi.getMarket();
  } catch (err) {
    if (!isNetworkError(err)) throw err;
    const cached = await getCachedMarket<Market>(MARKET).catch(() => undefined);
    if (!cached) throw err;
    return { ...(await withQueuedChanges(cached)), fromCache: true };
  }
  const current = await withQueuedChanges(market);
  await saveMarket(current);
  return current;
}

export async function loadBaseFoods(): Promise<BaseFood[]> {
  try {
    const foods = await marketApi.getBaseFoods();
    await saveMarketToCache(BASE_FOODS, foods).catch(() => {});
    return foods;
  } catch (err) {
    if (!isNetworkError(err)) throw err;
    const cached = await getCachedMarket<BaseFood[]>(BASE_FOODS).catch(
      () => undefined,
    );
    if (!cached) throw err;
    return cached;
  }
}

async function send(change: MarketChange): Promise<void> {
  if (change.op === "update") {
    await marketApi.updateItem(change.id, change.payload);
    return;
  }
  try {
    await marketApi.deleteItem(change.id);
  } catch (err) {
    // Already gone, e.g. deleted from another device.
    if (!isApiError(err) || err.status !== 404) throw err;
  }
}

/** Resolves to true when the change was queued instead of sent. */
export async function changeItem(change: MarketChange): Promise<boolean> {
  const isSame = isItem(change.id);
  const waiting = await getQueuedOps("market").catch(() => []);
  const queued = await sendOrQueue<boolean>({
    // A direct request would overtake the older change and then be undone by it.
    queueOnly: waiting.some(isSame),
    send: async () => {
      await send(change);
      await dropPendingOps("market", isSame).catch(() => {});
      return false;
    },
    queue: async () => {
      await replacePendingOp("market", isSame, (replaced) => ({
        type: "market",
        idempotencyKey: generateIdempotencyKey(),
        payload:
          change.op === "delete"
            ? { op: "delete", backend_id: change.id }
            : {
                ...Object.assign({}, ...replaced.map((op) => op.payload)),
                ...updateMarketItemToBackend(change.payload),
                op: "update",
                backend_id: change.id,
              },
      }));
      return true;
    },
  });
  if (queued && connectivityManager.isOnline())
    void syncManager.syncAfterCurrent();
  return queued;
}

/**
 * Regenerating replaces the items, so changes queued for the old ones are sent
 * first; any left over would only come back as rejected.
 */
export async function regenerateMarket(): Promise<Market> {
  const waiting = await getQueuedOps("market").catch(() => []);
  if (waiting.length > 0) await syncManager.syncAfterCurrent();
  const market = await marketApi.regenerate(true);
  const ids = new Set(market.items.map((i) => i.id));
  await dropPendingOps(
    "market",
    (op) => !ids.has(Number(op.payload.backend_id)),
  ).catch(() => {});
  return market;
}
