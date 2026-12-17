interface BrandMarkProps {
  size?: number;
  className?: string;
  inverse?: boolean;
}

export function BrandMark({
  size = 24,
  className,
  inverse = false,
}: BrandMarkProps) {
  return (
    <span
      role="img"
      aria-label="OKroot"
      className={className}
      style={{
        display: "inline-flex",
        alignItems: "baseline",
        fontFamily: "var(--okroot-font-family-display)",
        fontSize: size,
        lineHeight: 1,
        letterSpacing: "-0.04em",
        flexShrink: 0,
      }}
    >
      <span style={{ color: "var(--okroot-color-action-primary)", fontWeight: 800 }}>OK</span>
      <span
        style={{
          color: inverse ? "var(--okroot-color-text-on-accent)" : "var(--okroot-color-text-primary)",
          fontWeight: 500,
        }}
      >
        root
      </span>
    </span>
  );
}
