import { cn } from "#ui/lib/cn";

interface CardProps {
  children: React.ReactNode;
  className?: string;
  padding?: string;
  onClick?: () => void;
  as?: React.ElementType;
  "aria-label"?: string;
  "aria-labelledby"?: string;
  role?: string;
}

export function Card({
  children,
  className,
  padding = "p-5",
  onClick,
  as: Tag = "div",
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
  role,
}: CardProps) {
  return (
    <Tag
      onClick={onClick}
      aria-label={ariaLabel}
      aria-labelledby={ariaLabelledBy}
      role={role}
      className={cn(
        "bg-surface rounded-surface border border-border",
        padding,
        onClick &&
          "cursor-pointer active:scale-[0.99] transition-transform duration-[150ms]",
        className,
      )}
    >
      {children}
    </Tag>
  );
}
