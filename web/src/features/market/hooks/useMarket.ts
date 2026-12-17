import { useCallback } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";

import { marketApi } from "@/features/market/api/marketApi";
import type {
  AddMarketItemPayload,
  UpdateMarketItemPayload,
} from "@/features/market/types/market";

const MARKET_KEY = ["market"] as const;

interface UseMarketResult {
  market: import("@/features/market/types/market").Market | undefined;
  baseFoods: import("@/features/market/types/market").BaseFood[];
  isLoading: boolean;
  error: Error | null;
  regenerate: () => Promise<import("@/features/market/types/market").Market>;
  addItem: (payload: AddMarketItemPayload) => Promise<import("@/features/market/types/market").MarketItem>;
  updateItem: (id: number, payload: UpdateMarketItemPayload) => Promise<import("@/features/market/types/market").MarketItem>;
  deleteItem: (id: number) => Promise<void>;
  toggleBought: (id: number, bought: boolean) => Promise<import("@/features/market/types/market").MarketItem>;
  refetch: () => void;
}

export function useMarket(): UseMarketResult {
  const queryClient = useQueryClient();

  const marketQuery = useQuery({
    queryKey: MARKET_KEY,
    queryFn: () => marketApi.getMarket(),
    staleTime: 60_000,
  });

  const baseFoodsQuery = useQuery({
    queryKey: [...MARKET_KEY, "base"] as const,
    queryFn: () => marketApi.getBaseFoods(),
    staleTime: 5 * 60_000,
  });

  const regenerateMutation = useMutation({
    mutationFn: () => marketApi.regenerate(true),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: MARKET_KEY });
    },
  });

  const addItemMutation = useMutation({
    mutationFn: (payload: AddMarketItemPayload) => marketApi.addItem(payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: MARKET_KEY });
    },
  });

  const updateItemMutation = useMutation({
    mutationFn: ({ id, payload }: { id: number; payload: UpdateMarketItemPayload }) =>
      marketApi.updateItem(id, payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: MARKET_KEY });
    },
  });

  const deleteItemMutation = useMutation({
    mutationFn: (id: number) => marketApi.deleteItem(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: MARKET_KEY });
    },
  });

  const regenerate = useCallback(
    () => regenerateMutation.mutateAsync(),
    [regenerateMutation],
  );

  const addItem = useCallback(
    (payload: AddMarketItemPayload) => addItemMutation.mutateAsync(payload),
    [addItemMutation],
  );

  const updateItem = useCallback(
    (id: number, payload: UpdateMarketItemPayload) =>
      updateItemMutation.mutateAsync({ id, payload }),
    [updateItemMutation],
  );

  const deleteItem = useCallback(
    (id: number) => deleteItemMutation.mutateAsync(id),
    [deleteItemMutation],
  );

  const toggleBought = useCallback(
    (id: number, bought: boolean) =>
      updateItemMutation.mutateAsync({ id, payload: { bought } }),
    [updateItemMutation],
  );

  return {
    market: marketQuery.data,
    baseFoods: baseFoodsQuery.data ?? [],
    isLoading: marketQuery.isLoading,
    error: marketQuery.error ?? null,
    regenerate,
    addItem,
    updateItem,
    deleteItem,
    toggleBought,
    refetch: () => void marketQuery.refetch(),
  };
}
