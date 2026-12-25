import { useState } from "react";
import { Plus } from "lucide-react";

import { Button, Input } from "@/shared/ui";
import { findBaseFood, suggestFoods } from "@/features/market/lib/foodSuggestions";
import type {
  AddMarketItemPayload,
  BaseFood,
} from "@/features/market/types/market";

interface AddMarketItemFormProps {
  /** Resolve to false when it was not added, to keep the typed name. */
  onAdd: (item: AddMarketItemPayload) => Promise<boolean | void>;
  disabled?: boolean;
  baseFoods?: BaseFood[];
  /** Names already in the market, never suggested again. */
  existingNames?: string[];
}

export function AddMarketItemForm({
  onAdd,
  disabled = false,
  baseFoods = [],
  existingNames = [],
}: AddMarketItemFormProps) {
  const [name, setName] = useState("");
  const [loading, setLoading] = useState(false);
  const suggestions = suggestFoods(baseFoods, existingNames, name);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    setLoading(true);
    try {
      const unit = findBaseFood(baseFoods, trimmed)?.defaultUnit;
      const added = await onAdd({ name: trimmed, ...(unit ? { unit } : {}) });
      if (added !== false) setName("");
    } finally {
      setLoading(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="flex flex-col gap-3 rounded-surface border border-border bg-surface p-[18px]"
    >
      <h3 className="m-0 font-display text-heading-md font-bold text-fg">
        Agregar ítem
      </h3>
      <Input
        aria-label="Agregar ítem"
        placeholder="Nombre del producto"
        value={name}
        onChange={(e) => setName(e.target.value)}
        autoComplete="off"
        disabled={disabled}
      />
      {!disabled && suggestions.length > 0 && (
        <div
          role="group"
          aria-label="Sugerencias"
          className="flex flex-wrap gap-2"
        >
          {suggestions.map((food) => (
            <Button
              key={food.id}
              variant="secondary"
              fullWidth={false}
              onClick={() => setName(food.name)}
            >
              {food.name}
            </Button>
          ))}
        </div>
      )}
      <Button
        type="submit"
        variant="secondary"
        disabled={disabled || !name.trim() || loading}
        aria-busy={loading}
        icon={<Plus size={18} strokeWidth={1.8} aria-hidden="true" />}
      >
        Agregar al mercado
      </Button>
    </form>
  );
}
