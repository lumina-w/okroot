import { Crown } from "lucide-react";

import { Pill } from "@/shared/ui";
import { useSubscriptionState } from "@/features/payments/stores/subscription";

interface SubscriptionBadgeProps {
  className?: string;
}

/** Compact Free / Pro indicator for the navbar/header. */
export function SubscriptionBadge({ className }: SubscriptionBadgeProps) {
  const { plan } = useSubscriptionState();
  const isPro = plan === "pro";

  return (
    <Pill
      variant={isPro ? "condition" : "onDeep"}
      icon={
        isPro ? (
          <Crown size={11} strokeWidth={2} aria-hidden="true" />
        ) : undefined
      }
      className={className}
    >
      {isPro ? "Pro" : "Gratis"}
    </Pill>
  );
}
