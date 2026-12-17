import { Flame } from "lucide-react";

import type { Streak } from "@/features/insights/types/insights";

interface StreakWidgetProps {
  streak: Streak | undefined;
}

function formatDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  try {
    return new Intl.DateTimeFormat("es-CO", {
      day: "numeric",
      month: "short",
    }).format(new Date(`${iso}T00:00:00`));
  } catch {
    return iso;
  }
}

export function StreakWidget({ streak }: StreakWidgetProps) {
  const current = streak?.currentStreak ?? 0;
  const longest = streak?.longestStreak ?? 0;
  const lastLogged = streak?.lastLogged ?? null;

  return (
    <div className="flex items-center gap-4 rounded-surface border border-accent-muted bg-accent-subtle p-5">
      <div
        className="grid h-14 w-14 shrink-0 place-items-center rounded-control bg-surface text-action"
        aria-hidden="true"
      >
        <Flame size={26} strokeWidth={1.8} />
      </div>
      <div className="flex min-w-0 flex-col gap-0.5">
        <p className="m-0 font-display text-[24px] font-extrabold tracking-[-0.03em] text-fg">
          {current} día{current === 1 ? "" : "s"} seguido
          {current === 1 ? "" : "s"}
        </p>
        <p className="m-0 font-body text-label-md text-accent">
          Récord: {longest} día{longest === 1 ? "" : "s"} · Último registro:{" "}
          {formatDate(lastLogged)}
        </p>
      </div>
    </div>
  );
}
