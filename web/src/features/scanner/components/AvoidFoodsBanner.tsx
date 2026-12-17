import { Link } from "react-router-dom";
import { ChevronRight, Crown, ShieldAlert } from "lucide-react";

import type { ScanResultDomain } from "@/features/scanner/types/scanner";

interface AvoidFoodsBannerProps {
  isPro: boolean;
  scans: ScanResultDomain[];
}

/** Entry card on ScannerPage leading to the Pro-only list of avoided foods. */
export function AvoidFoodsBanner({ isPro, scans }: AvoidFoodsBannerProps) {
  const avoidCount = scans.filter(
    (s) => s.verdict === "no" || s.verdict === "caution",
  ).length;

  return (
    <Link
      to="/scanner/avoid"
      className="flex items-center gap-3 rounded-surface border border-border bg-gradient-to-br from-accent-subtle via-surface to-accent-muted/50 p-4 text-left shadow-raised transition-colors duration-150 hover:border-action focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
    >
      <span
        aria-hidden="true"
        className="grid h-11 w-11 shrink-0 place-items-center rounded-control bg-danger-subtle text-danger"
      >
        <ShieldAlert size={20} strokeWidth={1.8} />
      </span>

      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex items-center gap-2">
          <span className="truncate font-display text-heading-md font-bold text-fg">
            Alimentos a evitar
          </span>
          {!isPro && (
            <span className="inline-flex shrink-0 items-center gap-1 rounded-control bg-action px-2 py-0.5 font-body text-eyebrow font-bold text-on-action">
              <Crown size={10} strokeWidth={2.2} aria-hidden="true" />
              Pro
            </span>
          )}
        </span>
        <span className="font-body text-label-md text-fg-muted">
          {isPro
            ? avoidCount > 0
              ? `${avoidCount} producto${avoidCount === 1 ? "" : "s"} escaneado${avoidCount === 1 ? "" : "s"} que no te convienen`
              : "Consulta rápida de productos que no debes comer"
            : "Guarda y busca lo que debes evitar cuando vayas a comprar"}
        </span>
      </span>

      <ChevronRight
        size={18}
        strokeWidth={1.8}
        aria-hidden="true"
        className="shrink-0 text-fg-muted"
      />
    </Link>
  );
}
