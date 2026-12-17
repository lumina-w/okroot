import { create } from "zustand";
import { useShallow } from "zustand/react/shallow";

import type {
  Plan,
  Subscription,
  SubscriptionStatus,
} from "@/features/payments/types/payments";

/**
 * Global subscription state, separate from auth. Source of truth for the
 * current plan across the app (badge, scanner limit, upgrade page). Fed by
 * {@link useSubscription}.
 */
export interface SubscriptionState {
  plan: Plan;
  status: SubscriptionStatus;
  isPro: boolean;
  period_end: string | null;
  scansUsed: number;
  scansLimit: number | null;
  scansRemaining: number | null;
  resetsAt: string | null;
  loading: boolean;
  error: string | null;
}

interface SubscriptionActions {
  setSubscription: (sub: Subscription) => void;
  setLoading: (loading: boolean) => void;
  setError: (error: string | null) => void;
  reset: () => void;
}

const initial: SubscriptionState = {
  plan: "free",
  status: "none",
  isPro: false,
  period_end: null,
  scansUsed: 0,
  scansLimit: null,
  scansRemaining: null,
  resetsAt: null,
  loading: false,
  error: null,
};

export const useSubscriptionStore = create<
  SubscriptionState & SubscriptionActions
>((set) => ({
  ...initial,
  setSubscription: (sub) =>
    set({
      plan: sub.plan,
      status: sub.status,
      isPro: sub.isPro,
      period_end: sub.periodEnd,
      scansUsed: sub.scansUsed,
      scansLimit: sub.scansLimit,
      scansRemaining: sub.scansRemaining,
      resetsAt: sub.resetsAt,
      error: null,
    }),
  setLoading: (loading) => set({ loading }),
  setError: (error) => set({ error }),
  reset: () => set({ ...initial }),
}));

/** Non-React accessor (logout cleanup, etc). */
export const subscriptionActions = {
  reset: () => useSubscriptionStore.getState().reset(),
  isPro: () => useSubscriptionStore.getState().isPro,
};

export interface SubscriptionView {
  plan: Plan;
  status: SubscriptionStatus;
  isPro: boolean;
  period_end: string | null;
  scansUsed: number;
  scansLimit: number | null;
  scansRemaining: number | null;
  resetsAt: string | null;
  loading: boolean;
  error: string | null;
}

/** Read-only view of the global subscription state. */
export const useSubscriptionState = (): SubscriptionView =>
  useSubscriptionStore(
    useShallow((s) => ({
      plan: s.plan,
      status: s.status,
      isPro: s.isPro,
      period_end: s.period_end,
      scansUsed: s.scansUsed,
      scansLimit: s.scansLimit,
      scansRemaining: s.scansRemaining,
      resetsAt: s.resetsAt,
      loading: s.loading,
      error: s.error,
    })),
  );
