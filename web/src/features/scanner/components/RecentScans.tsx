import { Link } from "react-router-dom";

import { formatRecentDate } from "@/features/scanner/lib/formatRecentDate";
import { VerdictBadge } from "@/features/scanner/components/VerdictBadge";
import { getVerdictTheme } from "@/shared/lib/verdictTheme";
import type { ScanResultDomain } from "@/features/scanner/types/scanner";

interface RecentScansProps {
  scans: ScanResultDomain[];
}

/** "Escaneos recientes" list shown under the capture card. */
export function RecentScans({ scans }: RecentScansProps) {
  if (scans.length === 0) return null;

  return (
    <section
      className="flex flex-col gap-2.5"
      aria-labelledby="recent-scans-title"
    >
      <div className="flex items-baseline justify-between">
        <h2
          id="recent-scans-title"
          className="m-0 font-display text-heading-lg font-extrabold text-fg"
        >
          Escaneos recientes
        </h2>
        <Link
          to="/scanner/history"
          className="rounded-full font-body text-label-md font-semibold text-action hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
        >
          Ver historial
        </Link>
      </div>
      <ul className="m-0 list-none overflow-hidden rounded-surface border border-border bg-surface p-0">
        {scans.map((s, i) => {
          const tile = getVerdictTheme(s.verdict);
          return (
            <li key={s.id}>
              <Link
                to={`/scanner/history/${s.id}`}
                className={`flex items-center gap-3 bg-surface px-4 py-3.5 text-left transition-colors duration-150 hover:bg-canvas focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus ${
                  i < scans.length - 1 ? "border-b border-subtle" : ""
                }`}
              >
                <span
                  aria-hidden="true"
                  className="grid h-10 w-10 shrink-0 place-items-center rounded-surface font-body text-[16px] font-extrabold"
                  style={{ background: tile.bg, color: tile.fg }}
                >
                  {tile.mark}
                </span>
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="truncate font-body text-body-md font-semibold text-fg">
                    {s.productName?.trim() || "Producto sin nombre"}
                  </span>
                  <span className="font-body text-[12.5px] text-fg-muted">
                    {formatRecentDate(s.createdAt ?? s.scannedAt)}
                  </span>
                </span>
                <VerdictBadge verdict={s.verdict} />
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
