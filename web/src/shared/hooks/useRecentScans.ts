import { useScannerStore } from "@/features/scanner/stores/scanner";

/**
 * Shared hook that exposes recent scan history from the scanner store.
 * Used by features that need to reference past scans (e.g. diary).
 *
 * @architecture-note This is an accepted cross-feature dependency.
 * The scanner history is read-only and used by multiple features.
 * See AGENTS.md for details on architectural debt.
 */
export function useRecentScans() {
  return useScannerStore((s) => s.history);
}
