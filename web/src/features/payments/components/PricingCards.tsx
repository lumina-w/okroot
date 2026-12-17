import { Check } from "lucide-react";

import { CheckoutButton } from "@/features/payments/components/CheckoutButton";
import type { CheckoutProvider } from "@/features/payments/types/payments";
import type { PricingPlan } from "@/features/payments/constants";

/** Format an amount from the backend; never hardcode the number. */
function formatPrice(amount: number, currency: string): string {
  if (!amount) return "Gratis";
  try {
    return new Intl.NumberFormat("es", {
      style: "currency",
      currency,
      maximumFractionDigits: currency === "COP" ? 0 : 2,
    }).format(amount);
  } catch {
    return `${amount} ${currency}`;
  }
}

const FALLBACK_FREE_FEATURES = [
  "30 escaneos de etiquetas por mes",
  "Diario y recetas básicas",
];

const FALLBACK_PRO_FEATURES = [
  "Escaneos de etiquetas ilimitados",
  "Insights avanzados y tendencias semanales",
  "Recetas premium sin límite",
  "Lista de compras inteligente y rotativa",
  "Sin anuncios · soporte prioritario",
];

interface PricingCardsProps {
  plans: PricingPlan[];
  isPro: boolean;
  onCheckout: (provider: CheckoutProvider) => void;
  pendingProvider: CheckoutProvider | null;
}

/** Pro card (with the Stripe checkout CTA) and the free plan card. */
export function PricingCards({
  plans,
  isPro,
  onCheckout,
  pendingProvider,
}: PricingCardsProps) {
  const free = plans.find((p) => p.id === "free");
  const pro = plans.find((p) => p.id === "pro");

  const freeFeatures = free?.features.length
    ? free.features
    : FALLBACK_FREE_FEATURES;
  const proFeatures = pro?.features.length
    ? pro.features
    : FALLBACK_PRO_FEATURES;

  return (
    <div className="flex w-full flex-col gap-4">
      {/* Pro */}
      <section
        aria-labelledby="plan-pro"
        className="flex flex-col gap-4 rounded-surface border border-action bg-accent-subtle p-6 shadow-featured"
      >
        <div className="flex items-center justify-between">
          <h3
            id="plan-pro"
            className="m-0 font-display text-heading-lg font-extrabold text-fg"
          >
            {pro?.name ?? "Pro"}
          </h3>
          <span className="rounded-full bg-action px-2.5 py-[5px] font-body text-eyebrow font-semibold leading-none tracking-normal text-on-action">
            Recomendado
          </span>
        </div>

        <p className="m-0 font-display text-[40px] font-extrabold leading-none tracking-[-0.045em] text-fg">
          {pro ? formatPrice(pro.amount, pro.currency) : "—"}
          {pro?.interval && (
            <span className="font-body text-body-md font-medium tracking-normal text-fg-muted">
              {" "}
              / {pro.interval === "month" ? "mes" : pro.interval}
            </span>
          )}
        </p>

        <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
          {proFeatures.map((f) => (
            <li
              key={f}
              className="flex items-start gap-2.5 font-body text-body-md text-fg-soft"
            >
              <span
                className="grid h-[22px] w-[22px] shrink-0 place-items-center rounded-full bg-action text-on-action"
                aria-hidden="true"
              >
                <Check size={13} strokeWidth={2.6} />
              </span>
              {f}
            </li>
          ))}
        </ul>

        {isPro ? (
          <div className="rounded-control bg-success-subtle px-4 py-3 text-center font-body text-body-sm font-semibold text-success">
            Ya tienes OKroot Pro. ¡Gracias!
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            <CheckoutButton
              provider="stripe"
              onCheckout={onCheckout}
              loading={pendingProvider === "stripe"}
              disabled={pendingProvider !== null}
            />
            <p className="m-0 text-center font-body text-[12.5px] text-fg-muted">
              Pago seguro con tarjeta vía Stripe. Cancela cuando quieras.
            </p>
          </div>
        )}
      </section>

      {/* Free */}
      <section
        aria-labelledby="plan-free"
        className="flex flex-col gap-3 rounded-surface border border-border bg-surface p-5"
      >
        <div className="flex items-center justify-between">
          <h3
            id="plan-free"
            className="m-0 font-display text-[20px] font-extrabold tracking-[-0.03em] text-fg"
          >
            {free?.name ?? "Gratis"}
          </h3>
          <span className="rounded-full bg-subtle px-2.5 py-[5px] font-body text-eyebrow font-semibold leading-none tracking-normal text-fg-soft">
            Tu plan
          </span>
        </div>
        <p className="m-0 font-display text-[28px] font-extrabold tracking-[-0.04em] text-fg">
          {free ? formatPrice(free.amount, free.currency) : "Gratis"}{" "}
          <span className="font-body text-body-sm font-medium tracking-normal text-fg-muted">
            para siempre
          </span>
        </p>
        <ul className="m-0 flex list-none flex-col gap-2 p-0 font-body text-body-sm text-fg-soft">
          {freeFeatures.map((f) => (
            <li key={f}>· {f}</li>
          ))}
        </ul>
      </section>
    </div>
  );
}
