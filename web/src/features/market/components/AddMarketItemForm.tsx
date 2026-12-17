import { useState } from "react";
import { Plus } from "lucide-react";

import { Button, Input } from "@/shared/ui";

interface AddMarketItemFormProps {
  onAdd: (name: string) => Promise<void>;
}

export function AddMarketItemForm({ onAdd }: AddMarketItemFormProps) {
  const [name, setName] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    setLoading(true);
    try {
      await onAdd(trimmed);
      setName("");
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
      />
      <Button
        type="submit"
        variant="secondary"
        disabled={!name.trim() || loading}
        aria-busy={loading}
        icon={<Plus size={18} strokeWidth={1.8} aria-hidden="true" />}
      >
        Agregar al mercado
      </Button>
    </form>
  );
}
