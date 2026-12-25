import { create } from "zustand";

interface ReactivationNoticeState {
  visible: boolean;
  show: () => void;
  dismiss: () => void;
}

/**
 * Says that the last sign-in cancelled a pending account deletion. It lives in
 * a store because the redirects after login replace the route state.
 */
export const useReactivationNoticeStore = create<ReactivationNoticeState>(
  (set) => ({
    visible: false,
    show: () => set({ visible: true }),
    dismiss: () => set({ visible: false }),
  }),
);
