import { useState } from "react";
import { Plus } from "lucide-react";

import { Button, Input } from "@/shared/ui";
import { useShoppingItems } from "@/features/shopping/hooks/useShoppingItems";
import {
  SHOPPING_CATEGORIES,
  type ShoppingCategory,
} from "@/features/shopping/types/shopping";

// Common food measures (covers solids, liquids, packaged + countable items).
const UNITS = [
  "unidad",
  "docena",
  "kg",
  "g",
  "mg",
  "l",
  "ml",
  "taza",
  "cucharada",
  "cucharadita",
  "paquete",
  "lata",
  "botella",
  "sobre",
  "rebanada",
  "porción",
  "pizca",
  "manojo",
  "diente",
] as const;

const SELECT_CLASS =
  "h-12 w-full rounded-control border-2 border-border-strong bg-surface px-3 font-body text-body-md capitalize text-fg outline-none transition-[border-color] duration-150 focus:border-action";
const FIELD_LABEL = "font-body text-label-md font-semibold text-fg-soft";

/**
 * Add a single item to the shopping list (online-first via recipesApi,
 * queued offline). Reused on both list views.
 */
export function AddItemForm({ onAdded }: { onAdded?: () => void }) {
  const { addItem } = useShoppingItems();
  const [name, setName] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [unit, setUnit] = useState("unidad");
  const [category, setCategory] = useState<ShoppingCategory>("otros");
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    const q = Number(quantity);
    if (!name.trim() || Number.isNaN(q) || q <= 0 || !unit.trim()) return;
    setBusy(true);
    try {
      await addItem({
        name: name.trim(),
        quantity: q,
        unit: unit.trim(),
        category,
      });
      setName("");
      setQuantity("1");
      setUnit("unidad");
      setCategory("otros");
      onAdded?.();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex animate-sheet-in flex-col gap-2.5 rounded-surface border border-border bg-surface p-4">
      <Input
        label="Alimento"
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder="Ej: arroz blanco"
        autoComplete="off"
      />
      <div className="grid grid-cols-2 gap-2">
        <div>
          <Input
            label="Cantidad"
            type="number"
            inputMode="decimal"
            min={0}
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
          />
        </div>
        <label className="flex flex-col gap-1.5">
          <span className={FIELD_LABEL}>Unidad</span>
          <select
            value={unit}
            onChange={(e) => setUnit(e.target.value)}
            className={SELECT_CLASS}
          >
            {UNITS.map((u) => (
              <option key={u} value={u}>
                {u}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label className="flex flex-col gap-1.5">
        <span className={FIELD_LABEL}>Categoría</span>
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value as ShoppingCategory)}
          className={SELECT_CLASS}
        >
          {SHOPPING_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </label>
      <Button
        variant="secondary"
        onClick={submit}
        disabled={busy || !name.trim()}
        aria-busy={busy}
        icon={<Plus size={18} strokeWidth={1.8} aria-hidden="true" />}
      >
        {busy ? "Agregando…" : "Agregar a mi lista"}
      </Button>
    </div>
  );
}
