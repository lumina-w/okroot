import { Sparkles } from "lucide-react";
import { Card, Pill } from "@/shared/ui";
import type { ScanComplementDetail } from "@/features/scanner/types/scanner";

interface ComplementRecommendationListProps {
  details?: ScanComplementDetail[];
  fallbackNames?: string[];
  title?: string;
}

/**
 * Renders the complement recommendations emitted by Claude (`DETALLE_COMPLEMENTOS`)
 * for `needs_complement` scans, explaining what to pair the product with and why.
 */
export function ComplementRecommendationList({
  details = [],
  fallbackNames = [],
  title = "Cómo acompañarlo para equilibrarlo",
}: ComplementRecommendationListProps) {
  if (details.length === 0 && fallbackNames.length === 0) return null;

  return (
    <section className="flex flex-col gap-2.5" aria-label={title}>
      <span className="font-body text-eyebrow font-semibold uppercase leading-none tracking-[0.08em] text-fg-muted">
        {title}
      </span>

      {details.length > 0 ? (
        <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
          {details.map((item) => (
            <Card
              key={item.complement}
              as="li"
              padding="p-3.5"
              className="flex flex-col gap-2 bg-accent-subtle/45 border-border-accent/60"
            >
              <div className="flex items-center gap-2">
                <Sparkles
                  size={15}
                  strokeWidth={2}
                  aria-hidden="true"
                  className="shrink-0 text-action"
                />
                <span className="font-display text-[16px] font-bold text-fg">
                  {item.complement}
                </span>
              </div>
              <p className="m-0 font-body text-body-sm leading-snug text-fg-soft">
                <strong className="font-semibold text-accent">
                  Por qué funciona:{" "}
                </strong>
                {item.why}
              </p>
            </Card>
          ))}
        </ul>
      ) : (
        <ul className="m-0 flex list-none flex-wrap gap-1.5 p-0">
          {fallbackNames.map((s) => (
            <li key={s}>
              <Pill variant="condition">{s}</Pill>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
