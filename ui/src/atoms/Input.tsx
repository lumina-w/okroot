import { forwardRef, useId } from "react";
import { cn } from "#ui/lib/cn";

interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  suffix?: React.ReactNode;
  /** 46px field with a 12px label, for dense grids. */
  compact?: boolean;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { label, error, suffix, compact, className, id, ...props },
  ref,
) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const errorId = `${inputId}-error`;
  const suffixId = `${inputId}-suffix`;

  const describedBy =
    [error ? errorId : null, suffix ? suffixId : null]
      .filter(Boolean)
      .join(" ") || undefined;

  return (
    <div className="flex flex-col gap-1.5 w-full">
      {label && (
        <label
          htmlFor={inputId}
          className={cn(
            "font-body font-semibold text-fg-soft",
            compact ? "text-eyebrow tracking-normal" : "text-label-md",
          )}
        >
          {label}
        </label>
      )}

      <div className="relative">
        <input
          ref={ref}
          id={inputId}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={cn(
            compact
              ? "w-full h-[46px] px-2.5 rounded-control bg-surface"
              : "w-full h-[52px] px-4 rounded-control bg-surface",
            "font-body text-body-md text-fg",
            "border-2 border-border-strong outline-none",
            "placeholder:text-fg-subtle",
            "transition-[border-color] duration-150",
            "focus:border-action",
            suffix && "pr-[52px]",
            error && "border-danger focus:border-danger",
            className,
          )}
          {...props}
        />
        {suffix && (
          <div
            id={suffixId}
            className="absolute right-[14px] top-1/2 -translate-y-1/2 font-body text-label-md text-fg-muted font-medium pointer-events-none select-none"
          >
            {suffix}
          </div>
        )}
      </div>

      {error && (
        <p
          id={errorId}
          role="alert"
          aria-live="polite"
          className="font-body text-label-md font-medium text-danger"
        >
          {error}
        </p>
      )}
    </div>
  );
});
