import { request, apiRoutes, unwrapData } from "@/shared/api";
import type {
  CheckoutPayload,
  CheckoutProvider,
  CheckoutResponse,
  CheckoutResponseBackend,
  Subscription,
  SubscriptionBackend,
} from "@/features/payments/types/payments";

function mapSubscription(b: SubscriptionBackend): Subscription {
  const plan = b.plan === "pro" ? "pro" : "free";
  const status = b.status ?? "none";
  return {
    plan,
    status,
    isPro: b.is_pro ?? (plan === "pro" && status === "active"),
    periodEnd: b.period_end ?? b.current_period_end ?? null,
    // Pro sends null limit/remaining (unlimited); free sends the monthly cap.
    scansUsed: b.scans_used ?? 0,
    scansLimit: b.scans_limit ?? null,
    scansRemaining: b.scans_remaining ?? null,
    resetsAt: b.resets_at ?? null,
  };
}

export const paymentsApi = {
  /** Current plan/status. Envelope-tolerant ({ data } or raw). */
  getSubscription(): Promise<Subscription> {
    return request<unknown>(apiRoutes.payments.subscription, {
      method: "GET",
    }).then((r) => mapSubscription(unwrapData<SubscriptionBackend>(r)));
  },

  /** Create a hosted-checkout session; returns the external URL to redirect to. */
  createCheckout(
    provider: CheckoutProvider,
    payload: CheckoutPayload = {},
  ): Promise<CheckoutResponse> {
    return request<unknown>(apiRoutes.payments.checkout(provider), {
      method: "POST",
      body: { plan: payload.plan ?? "pro", ...payload },
    }).then((r) => {
      const data = unwrapData<CheckoutResponseBackend>(r);
      const url = data.checkout_url ?? data.url ?? "";
      return { checkoutUrl: url };
    });
  },
};
