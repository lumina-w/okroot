import { Check, Trash2, RotateCcw } from "lucide-react";

import { cn } from "@/shared/lib/utils";
import type { MarketItem } from "@/features/market/types/market";

interface MarketItemCardProps {
  item: MarketItem;
  onToggleBought: (id: number, bought: boolean) => void;
  onDelete: (id: number) => void;
}

/** One market row; the page groups rows inside a single white card. */
export function MarketItemCard({
  item,
  onToggleBought,
  onDelete,
}: MarketItemCardProps) {
  return (
    <div
      className={cn(
        "flex items-center gap-3 border-b border-subtle py-2.5 pl-4 pr-2 transition-opacity duration-150 last:border-b-0",
        item.bought && "opacity-50",
      )}
    >
      <button
        type="button"
        onClick={() => onToggleBought(item.id, !item.bought)}
        className={cn(
          "grid h-[26px] w-[26px] shrink-0 place-items-center rounded-sm border-[1.5px] p-0 transition-colors duration-150",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2",
          item.bought
            ? "border-action bg-action text-on-action"
            : "border-border-strong bg-transparent text-transparent hover:border-action",
        )}
        aria-label={
          item.bought ? "Marcar como no comprado" : "Marcar como comprado"
        }
      >
        <Check size={14} strokeWidth={2.6} aria-hidden="true" />
      </button>
      <div className="flex min-w-0 flex-1 flex-col gap-px">
        <p
          className={cn(
            "m-0 truncate font-body text-body-md font-medium text-fg",
            item.bought && "line-through",
          )}
        >
          {item.name}
        </p>
        {(item.quantity || item.unit) && (
          <p className="m-0 font-body text-[12.5px] text-fg-muted">
            {[item.quantity, item.unit].filter(Boolean).join(" ")}
          </p>
        )}
      </div>
      {item.isRotative && (
        <RotateCcw
          size={14}
          strokeWidth={1.8}
          className="shrink-0 text-fg-muted"
          aria-label="Ítem rotativo"
        />
      )}
      {item.source && (
        <span className="shrink-0 rounded-full bg-accent-subtle px-[9px] py-[3px] font-body text-label-sm font-semibold leading-none text-accent">
          {item.source}
        </span>
      )}
      <button
        type="button"
        onClick={() => onDelete(item.id)}
        className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-border-strong transition-colors duration-150 hover:bg-danger-subtle hover:text-danger focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
        aria-label={`Eliminar ${item.name}`}
      >
        <Trash2 size={16} strokeWidth={1.8} aria-hidden="true" />
      </button>
    </div>
  );
}
