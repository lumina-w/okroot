import { useState } from "react";

import { MainLayout } from "@/shared/layout/MainLayout";
import { Header, Toast, type ToastMessage } from "@/shared/ui";
import { PricingCards } from "@/features/payments/components/PricingCards";
import { PLANS } from "@/features/payments/constants";
import { isApiError } from "@/shared/api";
import { useSubscription } from "@/features/payments/hooks/useSubscription";
import { usePageTitle } from "@/shared/lib/usePageTitle";
import type { CheckoutProvider } from "@/features/payments/types/payments";

export default function Upgrade() {
  usePageTitle("Mejorar a Pro");
  const { isPro, checkout } = useSubscription();
  const [pendingProvider, setPendingProvider] =
    useState<CheckoutProvider | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const handleCheckout = async (provider: CheckoutProvider) => {
    setPendingProvider(provider);
    try {
      const { checkoutUrl } = await checkout(provider);
      if (!checkoutUrl) {
        setToast({
          message: "No se pudo iniciar el pago. Intenta de nuevo.",
          variant: "error",
        });
        setPendingProvider(null);
      }
      // On success the browser is redirected out of the SPA.
    } catch (err) {
      const message = isApiError(err)
        ? err.message
        : "No se pudo iniciar el pago. Intenta de nuevo.";
      setToast({ message, variant: "error" });
      setPendingProvider(null);
    }
  };

  return (
    <MainLayout>
      <Header
        eyebrow="Plan premium"
        title={
          <>
            Escanea sin <span className="text-gradient-action">límite.</span>
          </>
        }
      />

      <div className="flex flex-col gap-4 px-5 pb-6 pt-4">
        <p className="m-0 font-body text-body-md text-fg-muted">
          La versión gratuita es tuya para siempre. Mejora cuando quieras.
        </p>

        <PricingCards
          plans={PLANS}
          isPro={isPro}
          onCheckout={handleCheckout}
          pendingProvider={pendingProvider}
        />
      </div>

      {toast && <Toast {...toast} onDismiss={() => setToast(null)} />}
    </MainLayout>
  );
}
