import { Check } from "lucide-react";

import { cn } from "#ui/lib/cn";

interface CheckboxProps extends Omit<
  React.InputHTMLAttributes<HTMLInputElement>,
  "type" | "size"
> {
  className?: string;
}

/**
 * Visual checkbox (24px, radius 8) backed by a real, screen-reader-visible
 * `<input type="checkbox">`. Wrap it in a `<label>` to make the row clickable.
 */
export function Checkbox({ className, checked, ...props }: CheckboxProps) {
  return (
    <span className={cn("relative inline-grid shrink-0", className)}>
      <input
        type="checkbox"
        checked={checked}
        className="peer absolute inset-0 z-10 m-0 h-full w-full cursor-pointer opacity-0"
        {...props}
      />
      <span
        aria-hidden="true"
        className={cn(
          "grid h-6 w-6 place-items-center rounded-sm border-[1.5px] text-on-action",
          "transition-[background-color,border-color] duration-150",
          "peer-focus-visible:ring-2 peer-focus-visible:ring-focus peer-focus-visible:ring-offset-2",
          checked
            ? "border-action bg-action"
            : "border-border-strong bg-transparent",
        )}
      >
        <Check
          size={13}
          strokeWidth={2.6}
          className={checked ? "opacity-100" : "opacity-0"}
        />
      </span>
    </span>
  );
}
