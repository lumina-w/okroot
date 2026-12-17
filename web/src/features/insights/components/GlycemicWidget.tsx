import { shortWeekdayLabel } from "@/shared/lib/dateUtils";
import { BarChart, type BarChartItem } from "@/shared/ui";
import {
  getClassificationColor,
  type GlycemicSummary,
} from "@/features/insights/types/insights";

interface GlycemicWidgetProps {
  glycemic: GlycemicSummary;
}

const COLOR: Record<
  ReturnType<typeof getClassificationColor>,
  { solid: string; bg: string; label: string }
> = {
  green: {
    solid: "var(--okroot-color-status-success)",
    bg: "var(--okroot-color-status-success-subtle)",
    label: "var(--okroot-color-status-success)",
  },
  yellow: {
    solid: "var(--okroot-color-status-warning-fill)",
    bg: "var(--okroot-color-status-warning-subtle)",
    label: "var(--okroot-color-status-warning)",
  },
  red: {
    solid: "var(--okroot-color-status-danger)",
    bg: "var(--okroot-color-status-danger-subtle)",
    label: "var(--okroot-color-status-danger)",
  },
};

const LABEL_ES: Record<"low" | "medium" | "high", string> = {
  low: "Baja",
  medium: "Media",
  high: "Alta",
};

const TITLE = "m-0 font-display text-heading-md font-bold text-fg";
const SHELL =
  "flex flex-col gap-3.5 rounded-surface border border-border bg-surface p-5";

export function GlycemicWidget({ glycemic }: GlycemicWidgetProps) {
  const overall = COLOR[getClassificationColor(glycemic.weeklyClassification)];

  if (glycemic.days.length === 0) {
    return (
      <div className={SHELL}>
        <h3 className={TITLE}>Carga glucémica</h3>
        <p className="m-0 py-4 text-center font-body text-body-sm text-fg-muted">
          Sin datos de carga glucémica esta semana.
        </p>
      </div>
    );
  }

  const maxGl = Math.max(...glycemic.days.map((d) => d.estimatedGl), 1);
  const items: BarChartItem[] = glycemic.days.map((d) => ({
    id: d.date,
    label: shortWeekdayLabel(d.date),
    heightPct: Math.max(6, Math.round((d.estimatedGl / maxGl) * 100)),
    ariaLabel: `${d.date}: GL ${d.estimatedGl.toFixed(0)}, clasificación ${d.classification}`,
    barClassName: "rounded-md",
    barStyle: {
      background: COLOR[getClassificationColor(d.classification)].solid,
    },
  }));

  return (
    <div className={SHELL}>
      <h3 className={TITLE}>Carga glucémica</h3>

      <div className="flex items-baseline gap-2.5">
        <p className="m-0 font-display text-[32px] font-extrabold tracking-[-0.04em] text-fg">
          {glycemic.weeklyAvgGl.toFixed(1).replace(".", ",")}
        </p>
        <span
          className="rounded-full px-2.5 py-1 font-body text-label-md font-semibold"
          style={{ background: overall.bg, color: overall.label }}
        >
          {LABEL_ES[glycemic.weeklyClassification]}
        </span>
        <span className="font-body text-[12.5px] text-fg-muted">
          promedio diario
        </span>
      </div>

      {glycemic.alert && (
        <p className="m-0 rounded-control bg-warning-subtle px-4 py-3 font-body text-label-md text-warning">
          {glycemic.alert}
        </p>
      )}

      <BarChart
        items={items}
        role="list"
        ariaLabel="Carga glucémica por día"
        heightClassName="h-[90px]"
        labelsInsideColumn
        columnClassName="flex h-full flex-col items-center justify-end gap-1.5"
        labelClassName="font-body text-label-sm font-semibold text-fg-muted"
      />

      <div className="flex gap-3.5 font-body text-eyebrow font-normal normal-case tracking-normal text-fg-muted">
        {(["green", "yellow", "red"] as const).map((k, i) => (
          <span key={k} className="flex items-center gap-[5px]">
            <span
              className="h-2 w-2 rounded-full"
              style={{ background: COLOR[k].solid }}
              aria-hidden="true"
            />
            {["Baja", "Media", "Alta"][i]}
          </span>
        ))}
      </div>
    </div>
  );
}
