interface HeaderProps {
  /** Large plain-text greeting or heading displayed above the eyebrow row. */
  greeting?: React.ReactNode;
  eyebrow?: string;
  /** Optional second chip rendered on the right of the eyebrow row. */
  secondaryEyebrow?: string;
  /** Optional metadata/subtitle block rendered right below the eyebrow row. */
  subtitle?: React.ReactNode;
  /** "primary" renders the eyebrow as a solid violet pill (Pro surfaces). */
  eyebrowTone?: "default" | "primary";
  title: React.ReactNode;
}

/** Screen title block: optional greeting + eyebrow pill(s) + optional subtitle + 40/800 title (DESIGN-SYSTEM §9). */
export function Header({
  greeting,
  eyebrow,
  secondaryEyebrow,
  subtitle,
  eyebrowTone = "default",
  title,
}: HeaderProps) {
  return (
    <header className="flex flex-col items-start gap-2.5 px-5 pt-7">
      {greeting && (
        <p className="m-0 font-display text-[24px] font-extrabold leading-tight tracking-[-0.03em] text-fg">
          {greeting}
        </p>
      )}
      {(eyebrow || secondaryEyebrow) && (
        <div className="flex w-full flex-wrap items-center justify-between gap-2">
          {eyebrow && (
            <p
              className={`m-0 rounded-control border px-3 py-1.5 font-body text-eyebrow font-semibold leading-none tracking-normal ${
                eyebrowTone === "primary"
                  ? "border-action bg-action text-on-action"
                  : "border-border bg-surface text-accent-emphasis"
              }`}
            >
              {eyebrow}
            </p>
          )}
          {secondaryEyebrow && (
            <p className="m-0 rounded-control border border-action bg-action px-3 py-1.5 font-body text-eyebrow font-semibold leading-none tracking-normal text-on-action shadow-sm">
              {secondaryEyebrow}
            </p>
          )}
        </div>
      )}
      {subtitle && <div className="flex flex-col gap-0.5">{subtitle}</div>}
      <h1 className="m-0 font-display text-display-md font-extrabold text-fg">
        {title}
      </h1>
    </header>
  );
}
