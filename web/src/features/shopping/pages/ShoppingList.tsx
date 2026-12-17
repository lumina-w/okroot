import { useState } from "react";
import { Link } from "react-router-dom";
import { Plus, Upload } from "lucide-react";

import { BackButton, Spinner, Alert, ConfirmSheet, StickyBar } from "@/shared/ui";
import { ShoppingListItem } from "@/features/shopping/components/ShoppingListItem";
import { AddItemForm } from "@/features/shopping/components/AddItemForm";
import { useShoppingItems } from "@/features/shopping/hooks/useShoppingItems";
import { downloadShoppingTemplate } from "@/features/shopping/lib/shoppingCsv";
import { usePageTitle } from "@/shared/lib/usePageTitle";
import { isApiError } from "@/shared/api";

export default function ShoppingList() {
  usePageTitle("Mi lista");
  const {
    visibleItems: visible,
    weekNumber,
    isLoading: loading,
    isError,
    error,
    toggleChecked,
    updateQuantity,
    removeItem,
  } = useShoppingItems();

  const [addOpen, setAddOpen] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<{
    id: number;
    name: string;
  } | null>(null);
  const [deleting, setDeleting] = useState(false);

  const handleConfirmDelete = async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      await removeItem(pendingDelete.id);
      setPendingDelete(null);
    } finally {
      setDeleting(false);
    }
  };

  const errMsg =
    isError && error && isApiError(error)
      ? error.message
      : isError
        ? "No se pudo cargar la lista."
        : null;

  const checkedCount = visible.filter((i) => i.checked).length;

  return (
    <div className="screen min-h-dvh pb-[120px]">
      <StickyBar left={<BackButton label="Volver" />} />
      <div className="flex flex-col gap-4 px-5 pt-3">

        <h1 className="m-0 font-display text-display-sm font-extrabold text-fg">
          Mi lista
        </h1>

        {/* Actions: manual add · CSV upload */}
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setAddOpen((o) => !o)}
            aria-expanded={addOpen}
            className="flex h-12 flex-1 items-center justify-center gap-1.5 rounded-full bg-action font-body text-body-md font-semibold text-on-action transition-colors duration-200 hover:bg-action-hover active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2"
          >
            <Plus size={16} strokeWidth={2} aria-hidden="true" />
            Agregar ítem
          </button>
          <Link
            to="/shopping-list/upload"
            className="flex h-12 flex-1 items-center justify-center gap-1.5 rounded-full border border-border bg-surface font-body text-body-md font-semibold text-action transition-[border-color,transform] duration-200 hover:border-action active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
          >
            <Upload size={16} strokeWidth={1.8} aria-hidden="true" />
            Subir CSV
          </Link>
        </div>

        {addOpen && <AddItemForm onAdded={() => setAddOpen(false)} />}

        <div className="flex items-center justify-between">
          <span className="font-body text-body-sm text-fg-muted">
            {!loading && visible.length > 0
              ? `${checkedCount} de ${visible.length} comprados · Semana ${weekNumber}`
              : ""}
          </span>
          <button
            type="button"
            onClick={downloadShoppingTemplate}
            className="rounded-full font-body text-label-md font-semibold text-action hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
          >
            Descargar plantilla
          </button>
        </div>

        {loading && (
          <div className="flex justify-center py-10">
            <Spinner size={32} />
          </div>
        )}

        {!loading && errMsg && <Alert variant="destructive">{errMsg}</Alert>}

        {!loading && !errMsg && visible.length === 0 && (
          <div className="rounded-surface border border-border bg-surface">
            <p className="m-0 p-6 text-center font-body text-body-sm text-fg-muted">
              Todavía no tienes ítems. Agrega uno o sube un CSV.
            </p>
          </div>
        )}

        {!loading && visible.length > 0 && (
          <ul className="m-0 list-none overflow-hidden rounded-surface border border-border bg-surface p-0">
            {visible.map((item) => (
              <ShoppingListItem
                key={item.id}
                item={item}
                onToggleChecked={(id) => void toggleChecked(id)}
                onUpdateQuantity={(id, q) => void updateQuantity(id, q)}
                onRemove={(id) =>
                  setPendingDelete({ id, name: item.name })
                }
              />
            ))}
          </ul>
        )}
      </div>

      <ConfirmSheet
        open={pendingDelete !== null}
        onOpenChange={(open) => {
          if (!open) setPendingDelete(null);
        }}
        title="¿Eliminar de la lista?"
        description={`Se eliminará "${pendingDelete?.name ?? ""}" de tu lista de compras. Esta acción no se puede revertir.`}
        confirmLabel={deleting ? "Eliminando…" : "Eliminar"}
        destructive
        isPending={deleting}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
