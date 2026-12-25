import { useCallback } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";

import { marketApi } from "@/features/market/api/marketApi";
import {
  applyChange,
  changeItem,
  loadBaseFoods,
  loadMarket,
  regenerateMarket,
  saveMarket,
  type MarketChange,
} from "@/features/market/lib/offlineMarket";
import type {
  AddMarketItemPayload,
  BaseFood,
  Market,
  MarketItem,
} from "@/features/market/types/market";

const MARKET_KEY = ["market"] as const;
const CHANGE_KEY = ["market", "change"] as const;

interface UseMarketResult {
  market: Market | undefined;
  baseFoods: BaseFood[];
  isLoading: boolean;
  error: Error | null;
  /** Needs a connection. */
  regenerate: () => Promise<Market>;
  /** Needs a connection. */
  addItem: (payload: AddMarketItemPayload) => Promise<MarketItem>;
  deleteItem: (id: number) => Promise<void>;
  toggleBought: (id: number, bought: boolean) => Promise<void>;
  refetch: () => void;
}

/** Puts an item back the way it was, where it was. */
function restoreItem(
  market: Market,
  item: MarketItem,
  position: number,
): Market {
  const items = market.items.filter((i) => i.id !== item.id);
  items.splice(position, 0, item);
  return { ...market, items };
}

export function useMarket(): UseMarketResult {
  const queryClient = useQueryClient();

  // "always": the default mode pauses offline, before the cache can be read.
  const marketQuery = useQuery({
    queryKey: MARKET_KEY,
    queryFn: loadMarket,
    staleTime: 60_000,
    networkMode: "always",
    refetchOnReconnect: "always",
  });

  const baseFoodsQuery = useQuery({
    queryKey: [...MARKET_KEY, "base"] as const,
    queryFn: loadBaseFoods,
    staleTime: 5 * 60_000,
    networkMode: "always",
    refetchOnReconnect: true,
  });

  const invalidate = () =>
    void queryClient.invalidateQueries({ queryKey: MARKET_KEY });

  const regenerateMutation = useMutation({
    mutationFn: regenerateMarket,
    networkMode: "always",
    onSuccess: invalidate,
  });

  const addItemMutation = useMutation({
    mutationFn: (payload: AddMarketItemPayload) => marketApi.addItem(payload),
    networkMode: "always",
    onSuccess: invalidate,
  });

  const { mutateAsync: change } = useMutation({
    mutationKey: CHANGE_KEY,
    mutationFn: changeItem,
    networkMode: "always",
    // One at a time, so two quick taps on an item reach the server in order.
    scope: { id: "market" },
    onMutate: async (next: MarketChange) => {
      const shown = queryClient.getQueryData<Market>(MARKET_KEY);
      if (!shown) return undefined;
      // A refetch already on its way would bring the old value back.
      await queryClient.cancelQueries({ queryKey: MARKET_KEY, exact: true });
      const position = shown.items.findIndex((i) => i.id === next.id);
      queryClient.setQueryData<Market>(
        MARKET_KEY,
        (m) => m && applyChange(m, next),
      );
      return position < 0
        ? undefined
        : { item: shown.items[position], position };
    },
    onError: (_err, _next, before) => {
      if (before)
        queryClient.setQueryData<Market>(
          MARKET_KEY,
          (m) => m && restoreItem(m, before.item, before.position),
        );
      invalidate();
    },
    onSuccess: async (queued) => {
      const shown = queryClient.getQueryData<Market>(MARKET_KEY);
      if (shown) await saveMarket(shown);
      // With other changes in flight, a refetch would briefly undo them.
      if (!queued && queryClient.isMutating({ mutationKey: CHANGE_KEY }) === 1)
        invalidate();
    },
  });

  const { mutateAsync: regenerateAsync } = regenerateMutation;
  const { mutateAsync: addItemAsync } = addItemMutation;

  return {
    market: marketQuery.data,
    baseFoods: baseFoodsQuery.data ?? [],
    isLoading: marketQuery.isLoading,
    error: marketQuery.error ?? null,
    regenerate: useCallback(() => regenerateAsync(), [regenerateAsync]),
    addItem: useCallback(
      (payload: AddMarketItemPayload) => addItemAsync(payload),
      [addItemAsync],
    ),
    deleteItem: useCallback(
      async (id: number) => {
        await change({ op: "delete", id });
      },
      [change],
    ),
    toggleBought: useCallback(
      async (id: number, bought: boolean) => {
        await change({ op: "update", id, payload: { bought } });
      },
      [change],
    ),
    refetch: () => void marketQuery.refetch(),
  };
}
