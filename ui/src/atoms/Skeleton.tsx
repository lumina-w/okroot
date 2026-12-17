import { cn } from "#ui/lib/cn";

type SkeletonProps = React.HTMLAttributes<HTMLDivElement>;

/**
 * Placeholder block shown while page data loads. Pulses opacity (no
 * gradient shimmer — stays on-brand) and freezes under
 * `prefers-reduced-motion` via the global reduced-motion rule.
 *
 *   <Skeleton className="h-4 w-32 rounded-sm" />
 */
export function Skeleton({ className, ...props }: SkeletonProps) {
  return (
    <div
      aria-hidden="true"
      className={cn("animate-skeleton bg-accent-muted rounded-md", className)}
      {...props}
    />
  );
}

/** A stack of skeleton text lines; last line is shortened. */
export function SkeletonText({
  lines = 3,
  className,
}: {
  lines?: number;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col gap-2", className)} aria-hidden="true">
      {Array.from({ length: lines }).map((_, i) => (
        <Skeleton
          key={i}
          className={cn("h-3.5", i === lines - 1 ? "w-2/3" : "w-full")}
        />
      ))}
    </div>
  );
}

/** White card shell with skeleton content inside — matches OKroot's Card. */
export function SkeletonCard({ className }: { className?: string }) {
  return (
    <div className={cn("bg-surface rounded-surface border border-border p-5", className)}>
      <Skeleton className="h-3 w-1/3 mb-3" />
      <Skeleton className="h-6 w-1/2 mb-2" />
      <Skeleton className="h-3 w-2/3" />
    </div>
  );
}
