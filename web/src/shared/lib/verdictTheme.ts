import type { Verdict } from "@/shared/types";

export interface VerdictThemeEntry {
  bg: string;
  fg: string;
  eyebrow: string;
  big: string;
  label: string;
  mark: string;
}

/**
 * Single source of truth for verdict colors, marks, and copy across the app
 * (DESIGN-SYSTEM §2).
 */
export const VERDICT_THEME: Record<Verdict, VerdictThemeEntry> = {
  ok: {
    bg: "var(--okroot-color-status-success-subtle)",
    fg: "var(--okroot-color-status-success)",
    eyebrow: "Seguro para ti",
    big: "Sí",
    label: "Apto",
    mark: "✓",
  },
  caution: {
    bg: "var(--okroot-color-status-warning-subtle)",
    fg: "var(--okroot-color-status-warning)",
    eyebrow: "Con cuidado",
    big: "Ojo",
    label: "Cuidado",
    mark: "!",
  },
  no: {
    bg: "var(--okroot-color-status-danger-subtle)",
    fg: "var(--okroot-color-status-danger)",
    eyebrow: "No apto para ti",
    big: "No",
    label: "No apto",
    mark: "✕",
  },
  needs_complement: {
    bg: "var(--okroot-color-status-warning-subtle)",
    fg: "var(--okroot-color-status-warning)",
    eyebrow: "Con cuidado",
    big: "Ojo",
    label: "Cuidado",
    mark: "!",
  },
  unknown: {
    bg: "var(--okroot-color-bg-subtle)",
    fg: "var(--okroot-color-text-muted)",
    eyebrow: "Sin información",
    big: "?",
    label: "Sin datos",
    mark: "?",
  },
};

export function getVerdictTheme(verdict: Verdict): VerdictThemeEntry {
  return VERDICT_THEME[verdict] ?? VERDICT_THEME.unknown;
}
