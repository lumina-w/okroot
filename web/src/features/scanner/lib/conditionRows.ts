import type {
  ScanResultDomain,
  ScanRiskLevel,
} from "@/features/scanner/types/scanner";

/** Conditions the user has active; one row is rendered for each. */
export interface ActiveConditions {
  celiac?: boolean;
  diabetes?: boolean;
  lactose?: boolean;
}

const CONDITIONS: {
  key: keyof ActiveConditions;
  label: string;
  match: RegExp;
}[] = [
  { key: "celiac", label: "Celiaquía", match: /celi|gluten/i },
  { key: "diabetes", label: "Diabetes", match: /diab|az[uú]car|sugar|gluc/i },
  { key: "lactose", label: "Intolerancia a la lactosa", match: /lact/i },
];

type RowState = "ok" | "caution" | "no";

export const ROW_MARK: Record<
  RowState,
  { mark: string; bg: string; fg: string }
> = {
  ok: { mark: "✓", bg: "var(--okroot-color-status-success-subtle)", fg: "var(--okroot-color-status-success)" },
  caution: {
    mark: "!",
    bg: "var(--okroot-color-status-warning-subtle)",
    fg: "var(--okroot-color-status-warning)",
  },
  no: { mark: "✕", bg: "var(--okroot-color-status-danger-subtle)", fg: "var(--okroot-color-status-danger)" },
};

function fallbackRowDetail(
  triggered: boolean,
  state: RowState,
  riskLevel: ScanRiskLevel,
): string {
  if (!triggered) return "Apto para esta condición";
  if (state === "no" || riskLevel === "contains")
    return "Afectada por los ingredientes detectados";
  if (riskLevel === "needs_complement")
    return "Requiere complemento nutricional";
  return "Posibles trazas en la elaboración";
}

/**
 * Builds the per-condition rows displayed in the scan result and detail screens.
 * Prefers `result.conditionEvaluations` emitted directly by Claude (`EVALUACION_CONDICIONES`),
 * falling back to `triggeredConditions` only for legacy scans.
 */
export function buildConditionRows(
  result: ScanResultDomain,
  active: ActiveConditions,
) {
  const claudeEvals = result.conditionEvaluations ?? [];

  if (claudeEvals.length > 0) {
    return claudeEvals.map((ev) => {
      const matched = CONDITIONS.find((c) => c.match.test(ev.condition));
      const state: RowState =
        ev.state === "ok" || ev.state === "caution" || ev.state === "no"
          ? ev.state
          : "caution";
      return {
        key: matched?.key ?? ev.condition,
        label: matched?.label ?? ev.condition,
        state,
        detail: ev.detail,
      };
    });
  }

  const rows = CONDITIONS.filter((c) => active[c.key]).map((c) => {
    const triggered = result.triggeredConditions.some((t) => c.match.test(t));
    const state: RowState = !triggered
      ? "ok"
      : result.verdict === "no"
        ? "no"
        : "caution";
    return {
      key: c.key,
      label: c.label,
      state,
      detail: fallbackRowDetail(triggered, state, result.riskLevel),
    };
  });
  if (rows.length > 0) return rows;

  return result.triggeredConditions.map((t) => {
    const matched = CONDITIONS.find((c) => c.match.test(t));
    const state: RowState = result.verdict === "no" ? "no" : "caution";
    return {
      key: t,
      label: matched?.label ?? t,
      state,
      detail: fallbackRowDetail(true, state, result.riskLevel),
    };
  });
}
