/* ── Backend shapes (snake_case) ────────────────────────────── */

export interface MarketItemBackend {
  id: number;
  name: string;
  quantity?: number | null;
  unit?: string | null;
  source: string;
  base_food?: BaseFoodBackend | null;
  is_purchased: boolean;
}

export interface MarketBackend {
  id: number;
  week_start: string;
  generated_at: string;
  items: MarketItemBackend[];
}

export interface BaseFoodBackend {
  id: number;
  name: string;
  category?: string | null;
  default_unit?: string;
}

/* ── Frontend shapes (camelCase) ────────────────────────────── */

export interface MarketItem {
  id: number;
  name: string;
  quantity?: number | null;
  unit?: string | null;
  category?: string | null;
  isRotative: boolean;
  rotationIndex?: number | null;
  bought: boolean;
  source?: string;
}

export interface Market {
  id: number;
  date: string;
  items: MarketItem[];
  /** Read from this device because the server did not answer. */
  fromCache?: boolean;
}

export interface BaseFood {
  id: number;
  name: string;
  category?: string | null;
  defaultUnit?: string;
}

export interface AddMarketItemPayload {
  name: string;
  quantity?: number;
  unit?: string;
}

export interface UpdateMarketItemPayload {
  name?: string;
  quantity?: number | null;
  unit?: string | null;
  bought?: boolean;
}

export const MARKET_CATEGORIES = [
  "fruit",
  "vegetable",
  "protein",
  "dairy",
  "grain",
  "other",
] as const;

export type MarketCategory = (typeof MARKET_CATEGORIES)[number];
