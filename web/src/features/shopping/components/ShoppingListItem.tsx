import { Trash2, RotateCw } from "lucide-react";

import { Checkbox, Stepper } from "@/shared/ui";
import type { ShoppingItemWithRotation } from "@/features/shopping/types/shopping";

interface ShoppingListItemProps {
  item: ShoppingItemWithRotation;
  onToggleChecked: (id: number) => void;
  onUpdateQuantity: (id: number, quantity: number) => void;
  onRemove: (id: number) => void;
}

export function ShoppingListItem({
  item,
  onToggleChecked,
  onUpdateQuantity,
  onRemove,
}: ShoppingListItemProps) {
  const id = item.id;
  if (id == null) return null;

  return (
    <li className="flex items-center gap-2.5 border-b border-subtle py-2.5 pl-4 pr-2 last:border-b-0">
      <Checkbox
        checked={item.checked}
        onChange={() => onToggleChecked(id)}
        aria-label={`Marcar ${item.name} como comprado`}
      />

      <div className="flex min-w-0 flex-1 flex-col gap-px">
        <div className="flex items-center gap-1.5">
          <span
            className={[
              "truncate font-body text-body-md font-medium",
              item.checked ? "text-border-strong line-through" : "text-fg",
            ].join(" ")}
          >
            {item.name}
          </span>
          {item.isRotative && (
            <RotateCw
              size={13}
              strokeWidth={1.8}
              className="shrink-0 text-action"
              aria-label="Item rotativo"
            />
          )}
        </div>
        <span className="truncate font-body text-[12.5px] text-fg-muted">
          {item.unit} · {item.category}
        </span>
      </div>

      <Stepper
        value={item.quantity}
        onDecrement={() => {
          if (item.quantity > 1) onUpdateQuantity(id, item.quantity - 1);
        }}
        onIncrement={() => onUpdateQuantity(id, item.quantity + 1)}
        decrementLabel={`Menos ${item.name}`}
        incrementLabel={`Más ${item.name}`}
      />

      <button
        type="button"
        onClick={() => onRemove(id)}
        aria-label={`Eliminar ${item.name}`}
        className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-border-strong transition-colors duration-150 hover:bg-danger-subtle hover:text-danger focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
      >
        <Trash2 size={16} strokeWidth={1.8} aria-hidden="true" />
      </button>
    </li>
  );
}
