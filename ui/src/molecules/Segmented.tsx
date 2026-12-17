import { cn } from "#ui/lib/cn";

interface SegmentedOption<T extends string> {
  value: T;
  label: string;
}

interface SegmentedProps<T extends string> {
  options: readonly SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  "aria-label": string;
  /** Ids: tab `${idPrefix}-${value}`, controlled panel `${idPrefix}-panel-${value}`. */
  idPrefix?: string;
  className?: string;
}

/** Pill container; the active segment is `ink` with white text. */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  "aria-label": ariaLabel,
  idPrefix,
  className,
}: SegmentedProps<T>) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={cn(
        "grid p-1 rounded-control bg-surface border border-border",
        className,
      )}
      style={{ gridTemplateColumns: `repeat(${options.length}, 1fr)` }}
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            role="tab"
            id={idPrefix ? `${idPrefix}-${opt.value}` : undefined}
            aria-selected={active}
            aria-controls={
              idPrefix ? `${idPrefix}-panel-${opt.value}` : undefined
            }
            onClick={() => onChange(opt.value)}
            className={cn(
              "h-10 rounded-control font-body text-body-sm font-semibold",
              "transition-colors duration-150",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus",
              active ? "bg-action text-on-action" : "bg-transparent text-fg",
            )}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
