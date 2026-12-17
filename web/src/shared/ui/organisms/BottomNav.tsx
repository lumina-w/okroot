import { NavLink } from "react-router-dom";
import {
  ScanLine,
  BookOpen,
  ChefHat,
  BarChart3,
  ShoppingBag,
  Crown,
} from "lucide-react";
import { cn } from "@/shared/lib/utils";
import { useAuthStore } from "@/features/auth/stores/auth";
import { purchasesEnabled } from "@/shared/lib/platform";

const BASE_TABS = [
  { to: "/scanner", label: "Escáner", Icon: ScanLine },
  { to: "/diary", label: "Diario", Icon: BookOpen },
  { to: "/recipes", label: "Recetas", Icon: ChefHat },
  { to: "/insights", label: "Semana", Icon: BarChart3 },
] as const;

const MARKET_TAB = {
  to: "/market",
  label: "Mercado",
  Icon: ShoppingBag,
} as const;
const PRO_TAB = { to: "/upgrade", label: "Pro", Icon: Crown } as const;

export function BottomNav() {
  const isPro = useAuthStore((s) => s.user?.isPro ?? false);
  // The native app has no purchase flow, so free users get no Pro tab.
  const tabs = isPro
    ? [...BASE_TABS, MARKET_TAB]
    : purchasesEnabled()
      ? [...BASE_TABS, PRO_TAB]
      : [...BASE_TABS];

  return (
    <nav
      aria-label="Navegación principal"
      className={cn(
        "fixed inset-x-3 bottom-[22px] z-30 mx-auto max-w-[calc(28rem-24px)]",
        "h-[70px] rounded-control px-1 shadow-navigation",
        "bg-canvas/90 backdrop-blur-[12px]",
        "grid",
        tabs.length === 5 ? "grid-cols-5" : "grid-cols-4",
      )}
    >
      {tabs.map(({ to, label, Icon }) => (
        <NavLink
          key={to}
          to={to}
          className={({ isActive }) =>
            cn(
              "flex flex-col items-center justify-center gap-1",
              "font-body font-semibold text-label-sm",
              "transition-colors duration-150",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus rounded-control",
              isActive ? "text-action" : "text-fg-muted",
            )
          }
        >
          {({ isActive }) => (
            <>
              <span
                className={cn(
                  "w-12 h-[30px] rounded-full grid place-items-center",
                  "transition-colors duration-200",
                  isActive ? "bg-accent-muted" : "bg-transparent",
                )}
              >
                <Icon size={22} strokeWidth={1.8} aria-hidden="true" />
              </span>
              <span>{label}</span>
            </>
          )}
        </NavLink>
      ))}
    </nav>
  );
}
