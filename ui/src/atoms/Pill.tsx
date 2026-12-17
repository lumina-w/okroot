import { cn } from "#ui/lib/cn";

export type PillVariant =
  | "condition"
  | "warning"
  | "ok"
  | "caution"
  | "no"
  | "onDeep"
  | "eyebrow"
  | "filter"
  | "filterActive";

const VARIANT_CLASSES: Record<PillVariant, string> = {
  condition: "bg-accent-subtle text-accent",
  warning: "bg-subtle text-fg-subtle",
  ok: "bg-success-subtle text-success",
  caution: "bg-warning-subtle text-warning",
  no: "bg-danger-subtle text-danger",
  onDeep: "bg-violet-20 text-on-accent",
  eyebrow: "bg-surface text-accent-emphasis border border-border",
  filter: "bg-surface text-fg border border-border",
  filterActive: "bg-action text-on-action border border-action",
};

interface PillProps {
  children: React.ReactNode;
  variant?: PillVariant;
  icon?: React.ReactNode;
  className?: string;
}

export function Pill({
  children,
  variant = "condition",
  icon,
  className,
}: PillProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-control whitespace-nowrap",
        "font-body font-semibold text-[12px] leading-none",
        "px-3 py-1.5",
        VARIANT_CLASSES[variant],
        className,
      )}
    >
      {icon && <span aria-hidden="true">{icon}</span>}
      {children}
    </span>
  );
}
