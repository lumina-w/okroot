import { Pill, type PillVariant } from "@/shared/ui";
import { getVerdictTheme } from "@/shared/lib/verdictTheme";
import type { ScanVerdict } from "@/features/scanner/types/scanner";

interface VerdictBadgeProps {
  verdict: ScanVerdict;
}

const VERDICT_TO_PILL: Record<ScanVerdict, PillVariant> = {
  ok: "ok",
  caution: "caution",
  needs_complement: "caution",
  no: "no",
  unknown: "warning",
};

/** Small state pill (mark + label) built on the design-system `Pill` atom. */
export function VerdictBadge({ verdict }: VerdictBadgeProps) {
  const cfg = getVerdictTheme(verdict);

  return (
    <Pill
      variant={VERDICT_TO_PILL[verdict] ?? "warning"}
      icon={cfg.mark}
      className="font-bold"
    >
      {cfg.label}
    </Pill>
  );
}
