import { Check } from "lucide-react";
import { cn } from "#ui/lib/cn";

interface SelectableCardProps {
  selected: boolean;
  onClick: () => void;
  title: string;
  subtitle?: string;
  icon?: React.ReactNode;
  id?: string;
  /** Use "radio" when the parent is a radiogroup (single-select); defaults to "checkbox" */
  role?: "checkbox" | "radio";
}

export function SelectableCard({
  selected,
  onClick,
  title,
  subtitle,
  icon,
  id,
  role = "checkbox",
}: SelectableCardProps) {
  const isRadio = role === "radio";

  return (
    <button
      type="button"
      id={id}
      onClick={onClick}
      role={role}
      aria-checked={selected}
      className={cn(
        "w-full flex items-center gap-3.5 rounded-control p-4",
        "text-left cursor-pointer border-2",
        "transition-[background-color,border-color,transform] duration-150",
        "active:scale-[0.99]",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2",
        selected ? "bg-accent-subtle border-action" : "bg-surface border-border",
      )}
    >
      {icon && (
        <div
          aria-hidden="true"
          className="w-11 h-11 rounded-surface shrink-0 grid place-items-center bg-accent-subtle text-action"
        >
          {icon}
        </div>
      )}

      <div className="flex-1 min-w-0 flex flex-col gap-0.5">
        <p className="font-display font-bold text-heading-md text-fg m-0">{title}</p>
        {subtitle && (
          <p className="font-body text-label-md text-fg-muted m-0">{subtitle}</p>
        )}
      </div>

      {isRadio ? (
        <div
          aria-hidden="true"
          className={cn(
            "w-[22px] h-[22px] rounded-full shrink-0 grid place-items-center border-2",
            selected ? "border-action" : "border-border",
          )}
        >
          <span
            className={cn(
              "w-2.5 h-2.5 rounded-full",
              selected ? "bg-action" : "bg-transparent",
            )}
          />
        </div>
      ) : (
        <div
          aria-hidden="true"
          className={cn(
            "w-[26px] h-[26px] rounded-full shrink-0 grid place-items-center border-[1.5px] text-on-action",
            selected
              ? "bg-action border-action"
              : "bg-transparent border-border-strong",
          )}
        >
          {selected && <Check size={15} strokeWidth={2.4} aria-hidden="true" />}
        </div>
      )}
    </button>
  );
}
