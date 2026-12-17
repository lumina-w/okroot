import { request, apiRoutes, unwrapData } from "@/shared/api";
import {
  mapBaseFood,
  mapMarket,
  mapMarketItem,
  addMarketItemToBackend,
  updateMarketItemToBackend,
} from "@/features/market/mappers/marketMapper";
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

export const marketApi = {
  getMarket(): Promise<Market> {
    return request<unknown>(apiRoutes.market.list, { method: "GET" }).then(
      (r) => mapMarket(unwrapData<MarketBackend>(r)),
    );
  },

  regenerate(force = false): Promise<Market> {
    return request<unknown>(apiRoutes.market.regenerate, {
      method: "POST",
      body: { force },
    }).then((r) => mapMarket(unwrapData<MarketBackend>(r)));
  },

  getBaseFoods(): Promise<BaseFood[]> {
    return request<unknown>(apiRoutes.market.base, { method: "GET" }).then(
      (r) => {
        const arr = unwrapData<BaseFoodBackend[]>(r);
        return Array.isArray(arr) ? arr.map(mapBaseFood) : [];
      },
    );
  },

  addItem(payload: AddMarketItemPayload): Promise<MarketItem> {
    return request<unknown>(apiRoutes.market.items, {
      method: "POST",
      body: addMarketItemToBackend(payload),
    }).then((r) => mapMarketItem(unwrapData<MarketItemBackend>(r)));
  },

  updateItem(id: number, payload: UpdateMarketItemPayload): Promise<MarketItem> {
    return request<unknown>(apiRoutes.market.item(id), {
      method: "PATCH",
      body: updateMarketItemToBackend(payload),
    }).then((r) => mapMarketItem(unwrapData<MarketItemBackend>(r)));
  },

  deleteItem(id: number): Promise<void> {
    return request<void>(apiRoutes.market.item(id), { method: "DELETE" });
  },
};
