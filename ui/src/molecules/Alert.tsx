import { useEffect } from "react";
import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";
import { cn } from "#ui/lib/cn";

export type AlertVariant = "destructive" | "error" | "info" | "success";
export type AlertPlacement = "inline" | "floating";

const VARIANT_CLASSES: Record<AlertVariant, string> = {
  destructive: "bg-danger-subtle text-danger",
  error: "bg-danger-subtle text-danger",
  info: "bg-accent-subtle text-accent",
  success: "bg-success-subtle text-success",
};

function VariantIcon({ variant }: { variant: AlertVariant }) {
  if (variant === "success") {
    return <CheckCircle2 size={16} strokeWidth={2} aria-hidden="true" className="shrink-0" />;
  }
  if (variant === "info") {
    return <Info size={16} strokeWidth={2} aria-hidden="true" className="shrink-0" />;
  }
  return <AlertCircle size={16} strokeWidth={2} aria-hidden="true" className="shrink-0" />;
}

export interface AlertProps {
  children: React.ReactNode;
  variant?: AlertVariant;
  placement?: AlertPlacement;
  /** Auto-dismiss delay in ms when `onDismiss` is provided. */
  autoHideMs?: number;
  onDismiss?: () => void;
  className?: string;
}

/**
 * Unified status/feedback banner for inline and floating messages
 * (saved, updated, loaded, info, or error).
 */
export function Alert({
  children,
  variant = "destructive",
  placement = "inline",
  autoHideMs,
  onDismiss,
  className,
}: AlertProps) {
  useEffect(() => {
    if (!autoHideMs || !onDismiss) return;
    const timer = setTimeout(onDismiss, autoHideMs);
    return () => clearTimeout(timer);
  }, [autoHideMs, onDismiss, children]);

  const role = variant === "destructive" || variant === "error" ? "alert" : "status";

  const banner = (
    <div
      role={role}
      aria-live="polite"
      className={cn(
        "flex items-center gap-2.5 rounded-control px-4 py-3",
        "font-body text-body-sm font-medium leading-snug",
        VARIANT_CLASSES[variant],
        placement === "floating" && "shadow-navigation animate-fade-in",
        className,
      )}
    >
      <VariantIcon variant={variant} />
      <div className="min-w-0 flex-1">{children}</div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Cerrar mensaje"
          className="grid h-6 w-6 shrink-0 place-items-center rounded-control opacity-75 transition-opacity hover:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
        >
          <X size={14} strokeWidth={2} aria-hidden="true" />
        </button>
      )}
    </div>
  );

  if (placement === "floating") {
    return (
      <div className="pointer-events-none fixed right-4 top-4 z-[90] w-[min(calc(100vw-2rem),360px)]">
        <div className="pointer-events-auto">{banner}</div>
      </div>
    );
  }

  return banner;
}
