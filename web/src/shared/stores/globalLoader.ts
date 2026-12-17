import { create } from "zustand";

interface GlobalLoaderState {
  pendingCount: number;
  startLoading: () => () => void;
}

export const useGlobalLoaderStore = create<GlobalLoaderState>((set) => ({
  pendingCount: 0,
  startLoading: () => {
    set((s) => ({ pendingCount: s.pendingCount + 1 }));
    let stopped = false;
    return () => {
      if (stopped) return;
      stopped = true;
      set((s) => ({ pendingCount: Math.max(0, s.pendingCount - 1) }));
    };
  },
}));
