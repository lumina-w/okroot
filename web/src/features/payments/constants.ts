import type { Plan } from "@/features/payments/types/payments";

export interface PricingPlan {
  id: Plan;
  name: string;
  amount: number;
  currency: string;
  interval: string | null;
  features: string[];
}

export const PLANS: PricingPlan[] = [
  {
    id: "free",
    name: "Gratis",
    amount: 0,
    currency: "USD",
    interval: null,
    features: [
      "30 escaneos de etiquetas por mes",
      "Diario y recetas básicas",
    ],
  },
  {
    id: "pro",
    name: "Pro",
    amount: 4.99,
    currency: "USD",
    interval: "month",
    features: [
      "Escaneos de etiquetas ilimitados",
      "Insights avanzados y tendencias semanales",
      "Recetas premium sin límite",
      "Mercado semanal personalizado",
      "Sin anuncios · soporte prioritario",
    ],
  },
];
