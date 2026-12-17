import { Search, ShieldAlert } from "lucide-react";
import { Card, Pill } from "@/shared/ui";
import type { ScanIngredientDetailDomain } from "@/features/scanner/types/scanner";

interface IngredientExplanationListProps {
  items: ScanIngredientDetailDomain[];
  title?: string;
}

/**
 * Unified ingredient breakdown using OKroot brand surfaces (`Card`, `Pill`,
 * `bg-accent-subtle`, `text-action`, `text-accent`). Renders each flagged
 * ingredient once with its condition pill, why it isn't suitable (`why`),
 * and how it was discovered on the label (`detectedAs`).
 */
export function IngredientExplanationList({
  items,
  title = "Ingredientes detectados",
}: IngredientExplanationListProps) {
  if (items.length === 0) return null;

  return (
    <section className="flex flex-col gap-2.5" aria-label={title}>
      <span className="font-body text-eyebrow font-semibold uppercase leading-none tracking-[0.08em] text-fg-muted">
        {title}
      </span>

      <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
        {items.map((item) => (
          <Card
            key={item.ingredient}
            as="li"
            padding="p-3.5"
            className="flex flex-col gap-2.5 bg-accent-subtle/45 border-border-accent/60"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-display text-[16px] font-bold text-fg">
                {item.ingredient}
              </span>
              {item.condition && (
                <Pill variant="condition">{item.condition}</Pill>
              )}
            </div>

            <div className="flex items-start gap-2 font-body text-body-sm text-fg-soft">
              <ShieldAlert
                size={15}
                strokeWidth={2}
                aria-hidden="true"
                className="mt-0.5 shrink-0 text-action"
              />
              <p className="m-0 leading-snug">
                <strong className="font-semibold text-accent">
                  Por qué no te conviene:{" "}
                </strong>
                {item.why}
              </p>
            </div>

            <div className="flex items-start gap-2 font-body text-label-md text-fg-muted">
              <Search
                size={14}
                strokeWidth={2}
                aria-hidden="true"
                className="mt-0.5 shrink-0 text-action"
              />
              <p className="m-0 leading-snug">
                <strong className="font-semibold text-fg-soft">
                  Cómo se descubrió:{" "}
                </strong>
                {item.detectedAs}
              </p>
            </div>
          </Card>
        ))}
      </ul>
    </section>
  );
}
