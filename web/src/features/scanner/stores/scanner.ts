import { create } from "zustand";

import type { ScanResult } from "@/shared/types";

interface ScannerState {
  currentResult: ScanResult | null;
  isLoading: boolean;
  error: string | null;
  history: ScanResult[];
  historyPage: number;
  historyHasMore: boolean;
  historyLoading: boolean;
}

interface ScannerActions {
  setResult: (result: ScanResult) => void;
  clearError: () => void;
  clearResult: () => void;
}

export const useScannerStore = create<ScannerState & ScannerActions>((set) => ({
  currentResult: null,
  isLoading: false,
  error: null,
  history: [],
  historyPage: 1,
  historyHasMore: false,
  historyLoading: false,

  setResult: (result) =>
    set((state) => ({
      currentResult: result,
      history: [result, ...state.history.filter((h) => h.id !== result.id)],
    })),
  clearError: () => set({ error: null }),
  clearResult: () => set({ currentResult: null }),
}));
