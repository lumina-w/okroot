import { cn } from "#ui/lib/cn";

interface StickyBarProps {
  left?: React.ReactNode;
  right?: React.ReactNode;
  className?: string;
}

/** Sticky top bar that keeps navigation controls (`BackButton`, history links, actions) pinned while scrolling. */
export function StickyBar({ left, right, className }: StickyBarProps) {
  return (
    <div
      className={cn(
        "sticky top-3 z-20 flex items-center justify-between gap-3",
        "mx-3 mt-3 rounded-control border border-border px-3 py-2 shadow-navigation",
        "bg-accent-subtle/90 backdrop-blur-[12px]",
        className,
      )}
    >
      <div className="flex min-w-0 items-center gap-2">{left}</div>
      {right && <div className="flex shrink-0 items-center gap-2">{right}</div>}
    </div>
  );
}
