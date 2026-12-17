import { useCallback, useEffect } from "react";
import {
  useMutation,
  useQuery,
  type UseMutationResult,
} from "@tanstack/react-query";

import { paymentsApi } from "@/features/payments/api/paymentsApi";
import { useAuthStore } from "@/features/auth/stores/auth";
import {
  useSubscriptionState,
  useSubscriptionStore,
} from "@/features/payments/stores/subscription";
import type {
  CheckoutPayload,
  CheckoutProvider,
  CheckoutResponse,
  Plan,
  SubscriptionStatus,
} from "@/features/payments/types/payments";
import type { ApiError } from "@/shared/types/http";

/** Fallback monthly scan cap for the free plan (backend is the source of truth). */
export const FREE_MONTHLY_SCAN_LIMIT = 30;

const SUBSCRIPTION_QUERY_KEY = ["subscription"] as const;

export interface UseSubscriptionResult {
  plan: Plan;
  status: SubscriptionStatus;
  period_end: string | null;
  loading: boolean;
  error: string | null;
  isPro: boolean;
  /** Free → monthly cap (e.g. 30), Pro → Infinity. */
  scanLimit: number;
  /** Monthly quota from the backend. remaining is Infinity for Pro. */
  scansUsed: number;
  scansRemaining: number;
  /** ISO 8601 date the free quota resets (1st of next month), or null. */
  resetsAt: string | null;
  refetch: () => void;
  /** Create a checkout session and redirect the browser to the hosted page. */
  checkout: (
    provider: CheckoutProvider,
    payload?: CheckoutPayload,
  ) => Promise<CheckoutResponse>;
  isCheckingOut: boolean;
  checkoutError: ApiError | null;
}

/**
 * Global subscription hook. Fetches GET /payments/subscription/ (cached/shared via
 * React Query), mirrors the result into the Zustand store, keeps `user.isPro`
 * in sync, and exposes the checkout action. Mount once in App for the initial
 * load; every other caller reuses the same query + store.
 */
export function useSubscription(): UseSubscriptionResult {
  const isLogged = useAuthStore((s) => Boolean(s.access && s.user));
  const setSubscription = useSubscriptionStore((s) => s.setSubscription);
  const setLoading = useSubscriptionStore((s) => s.setLoading);
  const setError = useSubscriptionStore((s) => s.setError);
  const {
    plan,
    status,
    period_end,
    loading,
    error,
    isPro: isProState,
    scansUsed,
    scansLimit,
    scansRemaining,
    resetsAt,
  } = useSubscriptionState();

  const query = useQuery({
    queryKey: SUBSCRIPTION_QUERY_KEY,
    queryFn: () => paymentsApi.getSubscription(),
    enabled: isLogged,
    staleTime: 60 * 1000,
  });

  // Mirror query → store.
  useEffect(() => {
    setLoading(query.isFetching);
  }, [query.isFetching, setLoading]);

  useEffect(() => {
    if (query.data) setSubscription(query.data);
  }, [query.data, setSubscription]);

  useEffect(() => {
    if (query.error) {
      const msg =
        query.error instanceof Error
          ? query.error.message
          : "No se pudo cargar tu plan.";
      setError(msg);
    }
  }, [query.error, setError]);

  // Keep the auth user's isPro flag aligned with the subscription plan so the
  // nav/banner react. Only write when it actually changed (avoid update loops).
  useEffect(() => {
    if (!query.data) return;
    const nextIsPro = query.data.isPro;
    const store = useAuthStore.getState();
    if (store.user && store.user.isPro !== nextIsPro) {
      store.updateUser({ isPro: nextIsPro });
    }
  }, [query.data]);

  const checkoutMutation: UseMutationResult<
    CheckoutResponse,
    ApiError,
    { provider: CheckoutProvider; payload?: CheckoutPayload }
  > = useMutation({
    mutationFn: ({ provider, payload }) =>
      paymentsApi.createCheckout(provider, payload),
    onSuccess: (res) => {
      if (res.checkoutUrl) {
        // External hosted checkout — leave the SPA entirely.
        window.location.assign(res.checkoutUrl);
      }
    },
  });

  const checkout = useCallback(
    (provider: CheckoutProvider, payload?: CheckoutPayload) =>
      checkoutMutation.mutateAsync({ provider, payload }),
    [checkoutMutation],
  );

  const isPro = isProState || plan === "pro";
  const limit = scansLimit ?? FREE_MONTHLY_SCAN_LIMIT;
  const remaining = isPro
    ? Infinity
    : (scansRemaining ?? Math.max(0, limit - scansUsed));

  return {
    plan,
    status,
    period_end,
    loading,
    error,
    isPro,
    scanLimit: isPro ? Infinity : limit,
    scansUsed,
    scansRemaining: remaining,
    resetsAt,
    refetch: () => void query.refetch(),
    checkout,
    isCheckingOut: checkoutMutation.isPending,
    checkoutError: checkoutMutation.error ?? null,
  };
}
