import { useNavigate } from "react-router-dom";
import { ChevronLeft } from "lucide-react";
import { cn } from "@/shared/lib/utils";

interface BackButtonProps {
  to?: string;
  /** Custom handler; replaces the default navigation. */
  onClick?: () => void;
  label?: string;
  className?: string;
}

export function BackButton({
  to,
  onClick,
  label = "Volver",
  className,
}: BackButtonProps) {
  const navigate = useNavigate();

  return (
    <button
      type="button"
      onClick={() => {
        if (onClick) onClick();
        else if (to) navigate(to);
        else navigate(-1);
      }}
      className={cn(
        "inline-flex items-center gap-1 h-10 pl-2 pr-3.5 rounded-control",
        "bg-surface border border-border",
        "font-body text-body-sm font-semibold text-fg",
        "transition-transform duration-200 active:scale-[0.98]",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus",
        className,
      )}
      aria-label={label}
    >
      <ChevronLeft size={18} strokeWidth={1.8} aria-hidden="true" />
      {label}
    </button>
  );
}
