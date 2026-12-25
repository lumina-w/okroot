import type {
  ScanResultDomain,
  UnreadableReason,
} from "@/features/scanner/types/scanner";

const UNREADABLE_TIPS: Record<UnreadableReason, string> = {
  blurry:
    "La foto salió borrosa. Apoya el envase, enfoca la lista de ingredientes y toma la foto sin mover el celular.",
  low_resolution:
    "La imagen tiene poca resolución. Acerca la cámara a la etiqueta y toma una foto más nítida.",
  poor_lighting:
    "Hay poca luz. Busca un lugar más iluminado y vuelve a tomar la foto.",
  glare:
    "Hay reflejos sobre la etiqueta. Inclina el envase para evitar el brillo y vuelve a intentarlo.",
  cropped_text:
    "Falta parte del texto. Encuadra la lista de ingredientes completa dentro de la foto.",
  no_ingredients_list:
    "No se ve la lista de ingredientes. Toma la foto del lado del envase donde aparece.",
};

const UNKNOWN_FALLBACK =
  "No pudimos leer la etiqueta con claridad. Suele pasar por foto borrosa, poca luz, reflejos sobre el envase o texto cortado. Vuelve a intentar enfocando la lista de ingredientes con buena iluminación.";

/**
 * Text under the product name. An unreadable label gets the tip for its cause
 * instead of the analysis text, which for those scans only repeats the cause.
 */
export function scanSummary(
  scan: Pick<ScanResultDomain, "verdict" | "analysisText" | "unreadableReason">,
): string {
  const text = scan.analysisText?.trim() ?? "";
  if (scan.verdict !== "unknown") return text;
  const tip = scan.unreadableReason && UNREADABLE_TIPS[scan.unreadableReason];
  return tip || text || UNKNOWN_FALLBACK;
}
