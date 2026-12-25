import { useState } from "react";
import { ChevronDown, Pencil, Trash2, Plus } from "lucide-react";
import { cn } from "@/shared/lib/utils";
import type { DiaryEntry } from "@/shared/types";

type MealItem = DiaryEntry & { backendId: number };

interface MealAccordionProps {
  emoji: string;
  title: string;
  /** Null when the user has no calorie target: only the total is shown. */
  kcalGoal: number | null;
  items: MealItem[];
  onAdd: () => void;
  onEdit: (id: string) => void;
  onRemove: (id: string) => void;
}

function entryMacroLine(item: MealItem): string {
  const parts: string[] = [];
  if (item.macros.kcal) parts.push(`${Math.round(item.macros.kcal)} kcal`);
  if (item.macros.protein) parts.push(`P ${item.macros.protein} g`);
  if (item.macros.carbs) parts.push(`C ${item.macros.carbs} g`);
  return parts.join(" · ");
}

export function MealAccordion({
  emoji,
  title,
  kcalGoal,
  items,
  onAdd,
  onEdit,
  onRemove,
}: MealAccordionProps) {
  const [open, setOpen] = useState(items.length > 0);
  const totalKcal = items.reduce((sum, x) => sum + x.macros.kcal, 0);
  const panelId = `meal-${title.toLowerCase()}-panel`;
  const buttonId = `meal-${title.toLowerCase()}-btn`;

  return (
    <section
      className="bg-surface rounded-surface border border-border overflow-hidden"
      aria-labelledby={buttonId}
    >
      <button
        id={buttonId}
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls={panelId}
        className="w-full bg-transparent border-none cursor-pointer px-[18px] py-4 flex items-center gap-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus"
      >
        <span aria-hidden="true" className="text-[20px] leading-none">
          {emoji}
        </span>
        <span className="flex-1 text-left font-display font-bold text-heading-md text-fg">
          {title}
        </span>
        <span
          className="font-body text-label-md text-fg-muted"
          aria-label={
            kcalGoal == null
              ? `${Math.round(totalKcal)} kcal consumidas`
              : `${Math.round(totalKcal)} de ${kcalGoal} kcal consumidas`
          }
        >
          {Math.round(totalKcal)}
          {kcalGoal != null && `/${kcalGoal}`} kcal
        </span>
        <ChevronDown
          size={18}
          color="var(--okroot-color-text-muted)"
          strokeWidth={1.8}
          aria-hidden="true"
          className={cn(
            "transition-transform duration-200",
            open && "rotate-180",
          )}
        />
      </button>

      {open && (
        <div
          id={panelId}
          role="region"
          className="border-t border-subtle px-[18px] pt-1 pb-3.5"
        >
          {items.length === 0 ? (
            <p className="my-2.5 font-body text-body-sm text-fg-muted">
              Todavía no registras nada aquí.
            </p>
          ) : (
            <ul className="p-0 m-0 list-none">
              {items.map((item) => {
                const macroLine = entryMacroLine(item);
                return (
                  <li
                    key={item.id}
                    className="flex items-center gap-3 py-2.5 border-b border-subtle"
                  >
                    <div
                      className="w-2 h-2 rounded-full bg-success shrink-0"
                      aria-hidden="true"
                    />
                    <div className="flex-1 min-w-0 flex flex-col gap-px">
                      <p className="font-body font-semibold text-[14.5px] text-fg m-0 truncate">
                        {item.name}
                      </p>
                      {macroLine && (
                        <p className="font-body text-[12.5px] text-fg-muted m-0">
                          {macroLine}
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => onEdit(item.id)}
                      className="w-11 h-11 grid place-items-center rounded-full text-border-strong transition-colors duration-150 hover:bg-accent-subtle hover:text-action focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                      aria-label={`Editar ${item.name}`}
                    >
                      <Pencil size={17} strokeWidth={1.8} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemove(item.id)}
                      className="w-11 h-11 grid place-items-center rounded-full text-border-strong transition-colors duration-150 hover:bg-danger-subtle hover:text-danger focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                      aria-label={`Eliminar ${item.name}`}
                    >
                      <Trash2 size={17} strokeWidth={1.8} aria-hidden="true" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}

          <button
            type="button"
            onClick={onAdd}
            aria-label={`Agregar alimento a ${title}`}
            className="mt-2.5 h-[42px] pl-3 pr-4 inline-flex items-center gap-1.5 rounded-full bg-accent-subtle text-action hover:text-accent font-body text-body-sm font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
          >
            <Plus size={16} strokeWidth={2} aria-hidden="true" />
            <span aria-hidden="true">Agregar alimento</span>
          </button>
        </div>
      )}
    </section>
  );
}
