import type { Macros, ScanResult } from "@/shared/types";
import type {
  ScanEntry,
  ScanMacros,
  ScanResultDomain,
} from "@/features/scanner/types/scanner";

/**
 * ScanMacros (backend) and Macros (shared, required numeric fields) don't
 * share field names, and ScanMacros has no home for `fiber_g`. Only resolve
 * a Macros object when kcal/protein/carbs/fat are all present.
 */
function mapScanMacros(macros?: ScanMacros | null): Macros | undefined {
  if (!macros) return undefined;
  const { kcal, protein_g, carbs_g, fat_g } = macros;
  if (kcal == null || protein_g == null || carbs_g == null || fat_g == null) {
    return undefined;
  }
  return { kcal, protein: protein_g, carbs: carbs_g, fat: fat_g };
}

/** Single source of truth for ScanEntry (backend, snake_case) → camelCase domain. */
export function mapScanEntry(entry: ScanEntry): ScanResultDomain {
  return {
    id: entry.id,
    verdict: entry.verdict,
    riskLevel: entry.risk_level,
    analysisText: entry.analysis_text,
    triggeredConditions: entry.triggered_conditions,
    conditionEvaluations: entry.condition_evaluations,
    productName: entry.product_name ?? null,
    brand: entry.brand ?? null,
    unreadableReason: entry.unreadable_reason ?? null,
    crossContaminationWarning: entry.cross_contamination_warning,
    hiddenIngredients: entry.hidden_ingredients,
    ingredientDetails: entry.ingredient_details?.map((d) => ({
      ingredient: d.ingredient,
      condition: d.condition,
      why: d.why,
      detectedAs: d.detected_as,
    })),
    suggestedComplements: entry.suggested_complements,
    complementDetails: entry.complement_details,
    macros: mapScanMacros(entry.macros),
    tokensUsed: entry.tokens_used,
    scannedAt: entry.scanned_at,
    createdAt: entry.created_at,
    imageUrl: entry.image_url ?? null,
    thumbnailUrl: entry.thumbnail_url ?? null,
  };
}

/**
 * Bridges a mapped scan into the legacy `ScanResult` shape the shared
 * cross-feature scanner store keeps (consumed by diary's useRecentScans).
 * Built on top of mapScanEntry so the snake_case→camelCase resolution —
 * including the ScanMacros/Macros mismatch — stays in one place.
 */
export function mapScanEntryToScanResult(entry: ScanEntry): ScanResult {
  const domain = mapScanEntry(entry);
  const id = typeof domain.id === "number" ? domain.id : Number(domain.id);
  return {
    id,
    verdict: domain.verdict,
    analysis_text: domain.analysisText,
    thumbnail_url: domain.thumbnailUrl ?? undefined,
    risk_level: domain.riskLevel,
    cross_contamination_warning: domain.crossContaminationWarning,
    triggered_conditions: domain.triggeredConditions,
    hidden_ingredients: domain.hiddenIngredients,
    tokens_used: domain.tokensUsed,
    created_at: domain.createdAt ?? domain.scannedAt ?? new Date().toISOString(),
    name: domain.productName ?? undefined,
    macros: domain.macros,
  };
}
