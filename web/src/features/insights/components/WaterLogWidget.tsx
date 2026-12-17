import { Droplet } from "lucide-react";

import type { WaterLog } from "@/features/insights/types/insights";

interface WaterLogWidgetProps {
  water: WaterLog | undefined;
  onGlassesChange: (glasses: number) => void | Promise<unknown>;
  isUpdating?: boolean;
}

const TOTAL_GLASSES = 8;

export function WaterLogWidget({
  water,
  onGlassesChange,
  isUpdating,
}: WaterLogWidgetProps) {
  const glasses = water?.glasses ?? 0;

  const handleToggle = (idx: number) => {
    if (isUpdating) return;
    const next = idx + 1 <= glasses ? idx : idx + 1;
    void onGlassesChange(next);
  };

  return (
    <div className="flex flex-col gap-3.5 rounded-surface border border-border bg-surface p-5">
      <div className="flex items-baseline justify-between">
        <h3 className="m-0 font-display text-heading-md font-bold text-fg">Agua</h3>
        <span className="font-body text-body-sm font-semibold text-fg">
          {glasses}/{TOTAL_GLASSES} vasos
        </span>
      </div>

      <div
        className="grid grid-cols-8 gap-1.5"
        role="group"
        aria-label="Vasos de agua"
      >
        {Array.from({ length: TOTAL_GLASSES }, (_, i) => {
          const filled = i < glasses;
          return (
            <button
              key={i}
              type="button"
              onClick={() => handleToggle(i)}
              disabled={isUpdating}
              aria-label={`Vaso ${i + 1}: ${filled ? "lleno" : "vacío"}`}
              aria-pressed={filled}
              className={`grid aspect-square place-items-center rounded-surface border p-0 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus disabled:opacity-50 ${
                filled
                  ? "border-action bg-accent-subtle text-action"
                  : "border-border bg-surface text-border-strong"
              }`}
            >
              <Droplet
                size={16}
                strokeWidth={1.8}
                aria-hidden="true"
                fill={filled ? "currentColor" : "none"}
              />
            </button>
          );
        })}
      </div>
    </div>
  );
}
