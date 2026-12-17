import type {
  ScanIngredientDetailDomain,
  ScanResultDomain,
  ScanRiskLevel,
} from "@/features/scanner/types/scanner";

const RISK_BASE_LABEL: Record<ScanRiskLevel, string> = {
  safe: "Seguro",
  trace_risk: "Trazas posibles",
  contains: "Contiene",
  needs_complement: "Requiere complemento",
  unknown: "Sin determinar",
};

export function normalizeConditionLabel(raw?: string): string | undefined {
  if (!raw) return undefined;
  const parts = raw
    .split(/[,/]+/)
    .map((piece) => {
      const p = piece.trim();
      const lower = p.toLowerCase();
      if (lower.includes("celi") || lower.includes("gluten"))
        return "Celiaquía";
      if (lower.includes("diab") || lower.includes("gluc")) return "Diabetes";
      if (lower.includes("lact")) return "Intolerancia a la lactosa";
      return p;
    })
    .filter(Boolean);
  return parts.length > 0 ? Array.from(new Set(parts)).join(" · ") : undefined;
}

/**
 * Formats a concrete, human-readable risk label under the product name
 * based strictly on what Claude detected in the scan.
 */
export function formatScanRiskSummary(
  scan: Pick<
    ScanResultDomain,
    | "riskLevel"
    | "hiddenIngredients"
    | "ingredientDetails"
    | "triggeredConditions"
  >,
): string {
  const detailNames = (scan.ingredientDetails ?? [])
    .map((d) => d.ingredient.trim())
    .filter(Boolean);
  const hiddenNames = (scan.hiddenIngredients ?? [])
    .map((n) => n.trim())
    .filter(Boolean);
  const names = detailNames.length > 0 ? detailNames : hiddenNames;

  const conditions = (scan.triggeredConditions ?? [])
    .map((c) => normalizeConditionLabel(c))
    .filter(Boolean);

  if (scan.riskLevel === "contains") {
    if (names.length > 0) {
      return `Contiene: ${names.join(", ")}`;
    }
    if (conditions.length > 0) {
      return `No apto para ${conditions.join(", ")}`;
    }
    return "Contiene ingredientes no aptos";
  }

  if (scan.riskLevel === "trace_risk") {
    if (names.length > 0) {
      return `Trazas posibles: ${names.join(", ")}`;
    }
    if (conditions.length > 0) {
      return `Trazas posibles (${conditions.join(", ")})`;
    }
    return "Trazas posibles";
  }

  return RISK_BASE_LABEL[scan.riskLevel] ?? "Sin determinar";
}

/**
 * Returns the structured per-ingredient explanations (`why` + `detectedAs`)
 * emitted directly by Claude in `DETALLE_INGREDIENTES`.
 */
export function resolveIngredientDetails(
  scan: Pick<ScanResultDomain, "ingredientDetails">,
): ScanIngredientDetailDomain[] {
  return (scan.ingredientDetails ?? [])
    .filter((item) => Boolean(item.ingredient?.trim()))
    .map((item) => ({
      ingredient: item.ingredient.trim(),
      condition: normalizeConditionLabel(item.condition),
      why: item.why.trim(),
      detectedAs: item.detectedAs.trim(),
    }));
}
