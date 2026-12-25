import type {
  AddMarketItemPayload,
  BaseFood,
  BaseFoodBackend,
  Market,
  MarketBackend,
  MarketItem,
  MarketItemBackend,
  UpdateMarketItemPayload,
} from "@/features/market/types/market";

export function mapMarketItem(b: MarketItemBackend): MarketItem {
  return {
    id: b.id,
    name: b.name,
    quantity: b.quantity ?? null,
    unit: b.unit ?? null,
    category: b.base_food?.category ?? "other",
    isRotative: false,
    rotationIndex: null,
    bought: b.is_purchased,
    source: b.source,
  };
}

export function mapMarket(b: MarketBackend): Market {
  return {
    id: b.id,
    date: b.week_start,
    items: b.items.map(mapMarketItem),
  };
}

export function mapBaseFood(b: BaseFoodBackend): BaseFood {
  return {
    id: b.id,
    name: b.name,
    category: b.category ?? null,
    defaultUnit: b.default_unit || undefined,
  };
}

export function addMarketItemToBackend(
  p: AddMarketItemPayload,
): Record<string, unknown> {
  const out: Record<string, unknown> = { name: p.name };
  if (p.quantity !== undefined) out.quantity = p.quantity;
  if (p.unit !== undefined) out.unit = p.unit;
  return out;
}

export function updateMarketItemToBackend(
  p: UpdateMarketItemPayload,
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (p.name !== undefined) out.name = p.name;
  if (p.quantity !== undefined) out.quantity = p.quantity;
  if (p.unit !== undefined) out.unit = p.unit;
  if (p.bought !== undefined) out.is_purchased = p.bought;
  return out;
}
