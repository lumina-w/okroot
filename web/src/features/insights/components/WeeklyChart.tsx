import { shortWeekdayLabel, todayIsoDate } from "@/shared/lib/dateUtils";
import { BarChart, type BarChartItem } from "@/shared/ui";
import type { WeeklyDay } from "@/features/insights/types/insights";

interface WeeklyChartProps {
  days: WeeklyDay[];
  /** Without a target the chart shows only what was eaten. */
  calorieTarget?: number | null;
}

/** Bar chart of calories per day, with a dashed line when there is a goal. */
export function WeeklyChart({ days, calorieTarget = null }: WeeklyChartProps) {
  if (days.length === 0) {
    return (
      <p className="py-6 text-center font-body text-body-sm text-fg-muted">
        Sin datos para esta semana.
      </p>
    );
  }

  const today = todayIsoDate();
  // Same proportion as the design: goal at ~82% of the chart height.
  const max = Math.max(
    1,
    (calorieTarget ?? 0) * (2200 / 1800),
    ...days.map((d) => d.totalCalories),
  );
  const targetPct =
    calorieTarget === null ? undefined : (calorieTarget / max) * 100;

  const items: BarChartItem[] = days.map((d) => {
    const isToday = d.date === today;
    const over = calorieTarget !== null && d.totalCalories > calorieTarget;
    return {
      id: d.date,
      label: shortWeekdayLabel(d.date),
      heightPct: Math.max(6, Math.round((d.totalCalories / max) * 100)),
      ariaLabel: `${d.date}: ${Math.round(d.totalCalories)} kcal`,
      barClassName: `box-border rounded-[10px] border transition-[height] duration-300 ${
        isToday
          ? "border-action bg-accent-muted"
          : over
            ? "border-transparent bg-warning-fill"
            : "border-transparent bg-action"
      }`,
    };
  });

  return (
    <div className="flex flex-col gap-3.5 rounded-surface border border-border bg-surface p-5">
      <div className="flex items-baseline justify-between">
        <h3 className="m-0 font-display text-heading-md font-bold text-fg">
          Calorías por día
        </h3>
        {calorieTarget !== null && (
          <span className="font-body text-[12.5px] text-fg-muted">
            Meta {calorieTarget}
          </span>
        )}
      </div>

      <BarChart
        items={items}
        ariaLabel="Gráfico semanal de calorías por día"
        heightClassName="h-[150px]"
        dashedLinePct={targetPct}
      />
    </div>
  );
}
