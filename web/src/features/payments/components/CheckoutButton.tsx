import { CreditCard } from "lucide-react";
import { Button } from "@/shared/ui";
import type { CheckoutProvider } from "@/features/payments/types/payments";

const PROVIDER_LABEL: Record<CheckoutProvider, string> = {
  stripe: "Pagar con tarjeta",
};

interface CheckoutButtonProps {
  provider: CheckoutProvider;
  onCheckout: (provider: CheckoutProvider) => void;
  loading?: boolean;
  disabled?: boolean;
}

/**
 * Single provider checkout CTA. Card data is never handled here — the click
 * asks the backend for a hosted-checkout URL and the browser is redirected out.
 */
export function CheckoutButton({
  provider,
  onCheckout,
  loading,
  disabled,
}: CheckoutButtonProps) {
  const label = PROVIDER_LABEL[provider];
  return (
    <Button
      variant="primary"
      size="lg"
      onClick={() => onCheckout(provider)}
      disabled={disabled || loading}
      aria-label={label}
      icon={<CreditCard size={18} strokeWidth={1.8} aria-hidden="true" />}
    >
      {loading ? "Redirigiendo…" : label}
    </Button>
  );
}
