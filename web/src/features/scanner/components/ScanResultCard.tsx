import { RotateCcw } from "lucide-react";
import { Alert, Button, Card, Pill } from "@/shared/ui";
import { getVerdictTheme } from "@/shared/lib/verdictTheme";
import { ComplementRecommendationList } from "@/features/scanner/components/ComplementRecommendationList";
import { IngredientExplanationList } from "@/features/scanner/components/IngredientExplanationList";
import { MacrosGrid } from "@/features/scanner/components/MacrosGrid";
import { VerdictBadge } from "@/features/scanner/components/VerdictBadge";
import {
  buildConditionRows,
  ROW_MARK,
  type ActiveConditions,
} from "@/features/scanner/lib/conditionRows";
import {
  formatScanRiskSummary,
  resolveIngredientDetails,
} from "@/features/scanner/lib/ingredientExplanations";
import type { ScanResultDomain } from "@/features/scanner/types/scanner";

/**
 * Shown when the verdict is `unknown` but the backend didn't return a concrete
 * reason. Always give the user actionable causes instead of a dead-end label.
 */
const UNKNOWN_FALLBACK =
  "No pudimos leer la etiqueta con claridad. Suele pasar por foto borrosa, poca luz, reflejos sobre el envase o texto cortado. Vuelve a intentar enfocando la lista de ingredientes con buena iluminación.";

interface ScanResultCardProps {
  result: ScanResultDomain;
  onRescan: () => void;
  /** The user's active conditions; drives the per-condition rows. */
  conditions?: ActiveConditions;
}

export function ScanResultCard({
  result,
  onRescan,
  conditions = {},
}: ScanResultCardProps) {
  const cfg = getVerdictTheme(result.verdict);
  const rows = buildConditionRows(result, conditions);
  const summary =
    result.analysisText?.trim() ||
    (result.verdict === "unknown" ? UNKNOWN_FALLBACK : "");
  const ingredientExplanations = resolveIngredientDetails(result);

  return (
    <Card
      as="article"
      padding="p-0"
      className="animate-verdict-in overflow-hidden rounded-surface shadow-featured"
      aria-label={`Resultado del análisis: ${result.productName ?? "producto"}`}
    >
      {/* Header uses brand surface (violet-soft) while keeping semantic green/amber/red only on VerdictBadge & big verdict */}
      <div
        className="flex items-start justify-between gap-3 border-b border-border bg-gradient-to-br from-accent-subtle via-surface to-accent-muted/50 px-[22px] pb-5 pt-[22px]"
        role="status"
        aria-live="assertive"
      >
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <h2 className="m-0 font-display text-[26px] font-extrabold leading-[1.08] tracking-[-0.035em] text-fg">
            {result.productName ?? "Producto sin nombre"}
          </h2>
          {result.brand && (
            <p className="m-0 font-body text-label-md text-fg-muted">
              {result.brand}
            </p>
          )}
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <VerdictBadge verdict={result.verdict} />
            <Pill variant="eyebrow" className="whitespace-normal leading-snug">
              {formatScanRiskSummary(result)}
            </Pill>
          </div>
          {summary && (
            <p className="m-0 pt-1 whitespace-pre-line font-body text-body-sm text-fg-soft">
              {summary}
            </p>
          )}
        </div>
        <span
          aria-hidden="true"
          className="shrink-0 font-display text-display-xl font-extrabold"
          style={{ color: cfg.fg }}
        >
          {cfg.big}
        </span>
      </div>

      {rows.length > 0 && (
        <ul className="m-0 list-none px-[22px] pb-1 pt-2">
          {rows.map((row) => {
            const m = ROW_MARK[row.state];
            return (
              <li
                key={row.key}
                className="flex items-center gap-3 border-b border-subtle py-3"
              >
                <span
                  aria-hidden="true"
                  className="grid h-[30px] w-[30px] shrink-0 place-items-center rounded-full font-body text-body-sm font-extrabold"
                  style={{ background: m.bg, color: m.fg }}
                >
                  {m.mark}
                </span>
                <span className="flex flex-1 flex-col gap-px">
                  <span className="font-body text-body-md font-semibold text-fg">
                    {row.label}
                  </span>
                  <span className="font-body text-label-md text-fg-muted">
                    {row.detail}
                  </span>
                </span>
              </li>
            );
          })}
        </ul>
      )}

      <div className="flex flex-col gap-4 px-[22px] pb-[22px] pt-3.5">
        {result.crossContaminationWarning && (
          <Alert variant="info">
            Posible contaminación cruzada en la elaboración.
          </Alert>
        )}

        <IngredientExplanationList items={ingredientExplanations} />

        {result.hiddenIngredients &&
          result.hiddenIngredients.length > 0 &&
          ingredientExplanations.length === 0 && (
            <div className="flex flex-col gap-2">
              <span className="font-body text-eyebrow font-semibold uppercase leading-none tracking-[0.08em] text-fg-muted">
                Ingredientes detectados
              </span>
              <ul className="m-0 flex list-none flex-wrap gap-1.5 p-0">
                {result.hiddenIngredients.map((h) => (
                  <li key={h}>
                    <Pill variant="condition">{h}</Pill>
                  </li>
                ))}
              </ul>
            </div>
          )}

        <ComplementRecommendationList
          details={result.complementDetails}
          fallbackNames={result.suggestedComplements}
        />

        <MacrosGrid macros={result.macros} />

        <Button
          variant="primary"
          onClick={onRescan}
          icon={<RotateCcw size={18} strokeWidth={1.8} aria-hidden="true" />}
        >
          Nuevo escaneo
        </Button>

        <p className="m-0 font-body text-eyebrow font-normal normal-case leading-normal tracking-normal text-fg-subtle">
          Es una ayuda para decidir, no reemplaza el criterio de tu médico.
        </p>
      </div>
    </Card>
  );
}
