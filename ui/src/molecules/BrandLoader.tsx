import { cn } from "#ui/lib/cn";

interface BrandLoaderProps {
  /** Renders as a full-viewport backdrop overlay (default) or inline block. */
  fullscreen?: boolean;
  label?: string;
  className?: string;
}

const LETTERS: { char: string; isBrandPrefix: boolean }[] = [
  { char: "O", isBrandPrefix: true },
  { char: "K", isBrandPrefix: true },
  { char: "r", isBrandPrefix: false },
  { char: "o", isBrandPrefix: false },
  { char: "o", isBrandPrefix: false },
  { char: "t", isBrandPrefix: false },
];

/**
 * Branded OKroot loader that writes out the exact UI wordmark (`OK` primary +
 * `root` ink) letter by letter.
 */
export function BrandLoader({
  fullscreen = true,
  label = "Cargando…",
  className,
}: BrandLoaderProps) {
  const wordmark = (
    <span
      aria-hidden="true"
      className="inline-flex items-baseline select-none"
      style={{
        fontFamily: "var(--okroot-font-family-display)",
        fontSize: 44,
        lineHeight: 1,
        letterSpacing: "-0.04em",
      }}
    >
      {LETTERS.map(({ char, isBrandPrefix }, index) => (
        <span
          key={`${char}-${index}`}
          className="okroot-write-letter inline-block"
          style={{
            color: isBrandPrefix ? "var(--okroot-color-action-primary)" : "var(--okroot-color-text-primary)",
            fontWeight: isBrandPrefix ? 800 : 500,
            animationDelay: `${index * 45}ms`,
          }}
        >
          {char}
        </span>
      ))}
      <span
        className="okroot-write-cursor ml-0.5 inline-block h-[0.82em] w-[2.5px] translate-y-[0.04em] rounded-full bg-action"
      />
    </span>
  );

  if (!fullscreen) {
    return (
      <div
        role="status"
        aria-label={label}
        aria-live="polite"
        className={cn("flex items-center justify-center py-6", className)}
      >
        {wordmark}
      </div>
    );
  }

  return (
    <div
      role="status"
      aria-label={label}
      aria-live="polite"
      className={cn(
        "fixed inset-0 z-[85] flex items-center justify-center bg-canvas/85 backdrop-blur-sm",
        className,
      )}
    >
      {wordmark}
    </div>
  );
}
