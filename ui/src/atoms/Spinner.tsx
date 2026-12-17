import { cn } from "#ui/lib/cn";

interface SpinnerProps {
  size?: number;
  className?: string;
  label?: string;
}

export function Spinner({
  size = 32,
  className,
  label = "Cargando…",
}: SpinnerProps) {
  return (
    <div
      role="status"
      aria-label={label}
      className={cn("animate-spin", className)}
      style={{
        width: size,
        height: size,
        display: "grid",
        placeItems: "center",
      }}
    >
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke="var(--okroot-color-action-primary)"
        strokeWidth="2.2"
        strokeLinecap="round"
        aria-hidden="true"
      >
        <path d="M21 12a9 9 0 1 1-6.219-8.56" />
      </svg>
    </div>
  );
}
