import { cn } from "#ui/lib/cn";

export interface BarChartItem {
  id: string;
  label: string;
  heightPct: number;
  ariaLabel: string;
  barClassName?: string;
  barStyle?: React.CSSProperties;
}

interface BarChartProps {
  items: BarChartItem[];
  ariaLabel: string;
  heightClassName?: string;
  dashedLinePct?: number;
  role?: "img" | "list";
  labelsInsideColumn?: boolean;
  labelClassName?: string;
  columnClassName?: string;
}

/** Vertical bar chart organism shared by Insights widgets. */
export function BarChart({
  items,
  ariaLabel,
  heightClassName = "h-[150px]",
  dashedLinePct,
  role = "img",
  labelsInsideColumn = false,
  labelClassName = "text-center font-body text-eyebrow font-semibold leading-none tracking-normal text-fg-muted",
  columnClassName = "flex h-full flex-col items-center justify-end",
}: BarChartProps) {
  const gridStyle: React.CSSProperties = {
    gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))`,
  };

  return (
    <>
      <div
        role={role}
        aria-label={ariaLabel}
        className={cn("relative grid items-end gap-2", heightClassName)}
        style={gridStyle}
      >
        {dashedLinePct !== undefined && (
          <div
            aria-hidden="true"
            className="absolute inset-x-0 border-t-[1.5px] border-dashed border-border-accent"
            style={{ bottom: `${dashedLinePct}%` }}
          />
        )}
        {items.map((item) => (
          <div
            key={item.id}
            role={role === "list" ? "listitem" : undefined}
            className={columnClassName}
          >
            <div
              className={cn("w-full", item.barClassName)}
              style={{ height: `${item.heightPct}%`, ...item.barStyle }}
              // As a list each bar is an image with its own name; as one
              // image (the default) the chart's aria-label already names it.
              {...(role === "list" ? { role: "img", "aria-label": item.ariaLabel } : {})}
            />
            {labelsInsideColumn && (
              <span className={labelClassName}>{item.label}</span>
            )}
          </div>
        ))}
      </div>

      {!labelsInsideColumn && (
        <div className="grid gap-2" style={gridStyle} aria-hidden="true">
          {items.map((item) => (
            <span key={item.id} className={labelClassName}>
              {item.label}
            </span>
          ))}
        </div>
      )}
    </>
  );
}
