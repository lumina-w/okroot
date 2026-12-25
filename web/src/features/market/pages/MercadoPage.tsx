import { useState } from "react";
import { RefreshCw, RotateCcw } from "lucide-react";

import { MainLayout } from "@/shared/layout/MainLayout";
import { Header, Spinner, Alert, Button, ConfirmSheet } from "@/shared/ui";
import { formatApiError } from "@/shared/api";
import { useMarket } from "@/features/market/hooks/useMarket";
import { usePageTitle } from "@/shared/lib/usePageTitle";
import { MarketItemCard } from "@/features/market/components/MarketItemCard";
import { AddMarketItemForm } from "@/features/market/components/AddMarketItemForm";
import type {
  AddMarketItemPayload,
  MarketItem,
} from "@/features/market/types/market";

function groupByCategory(items: MarketItem[]): Record<string, MarketItem[]> {
  const groups: Record<string, MarketItem[]> = {};
  for (const item of items) {
    const key = item.category ?? "otros";
    if (!groups[key]) groups[key] = [];
    groups[key].push(item);
  }
  return groups;
}

export default function MercadoPage() {
  usePageTitle("Mercado");
  const {
    market,
    baseFoods,
    isLoading,
    error,
    regenerate,
    addItem,
    toggleBought,
    deleteItem,
    refetch,
  } = useMarket();
  const [regenerating, setRegenerating] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<{
    id: number;
    name: string;
  } | null>(null);
  const [deleting, setDeleting] = useState(false);

  const handleConfirmDelete = async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    setActionError(null);
    try {
      await deleteItem(pendingDelete.id);
      setPendingDelete(null);
    } catch (err) {
      setActionError(formatApiError(err, "No se pudo eliminar el producto."));
    } finally {
      setDeleting(false);
    }
  };

  const handleRegenerate = async () => {
    setRegenerating(true);
    setActionError(null);
    try {
      await regenerate();
    } catch (err) {
      setActionError(formatApiError(err, "No se pudo regenerar el mercado."));
    } finally {
      setRegenerating(false);
    }
  };

  const handleAdd = async (item: AddMarketItemPayload) => {
    setActionError(null);
    try {
      await addItem(item);
    } catch (err) {
      setActionError(formatApiError(err, "No se pudo agregar el producto."));
    }
  };

  if (isLoading) {
    return (
      <MainLayout>
        <Header
          eyebrow="Tu semana · Pro"
          eyebrowTone="primary"
          title="Mercado"
        />
        <div
          className="flex justify-center py-10"
          role="status"
          aria-label="Cargando mercado"
        >
          <Spinner size={32} />
        </div>
      </MainLayout>
    );
  }

  if (error) {
    return (
      <MainLayout>
        <Header
          eyebrow="Tu semana · Pro"
          eyebrowTone="primary"
          title="Mercado"
        />
        <div className="flex flex-col gap-3 px-5 pt-4">
          <Alert variant="destructive">
            {formatApiError(error, "No se pudo cargar el mercado.")}
          </Alert>
          <Button
            variant="secondary"
            onClick={refetch}
            icon={<RotateCcw size={16} strokeWidth={1.8} aria-hidden="true" />}
          >
            Reintentar
          </Button>
        </div>
      </MainLayout>
    );
  }

  const items = market?.items ?? [];
  const groups = groupByCategory(items);
  const unbought = items.filter((i) => !i.bought).length;

  return (
    <MainLayout>
      {actionError && (
        <Alert
          variant="destructive"
          placement="floating"
          autoHideMs={4000}
          onDismiss={() => setActionError(null)}
        >
          {actionError}
        </Alert>
      )}
      <Header eyebrow="Tu semana · Pro" eyebrowTone="primary" title="Mercado" />

      <div className="flex flex-col gap-4 px-5 pb-6 pt-4">
        <div className="flex items-center justify-between">
          <p className="m-0 font-body text-body-sm text-fg-muted">
            {unbought > 0
              ? `${unbought} ítem${unbought === 1 ? "" : "s"} por comprar`
              : "Todo comprado"}
          </p>
          <button
            type="button"
            onClick={handleRegenerate}
            disabled={regenerating}
            className="flex h-10 items-center gap-1.5 rounded-full border border-border bg-surface px-3.5 font-body text-body-sm font-semibold text-fg transition-colors duration-150 hover:border-action focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus disabled:opacity-50"
          >
            <RefreshCw
              size={16}
              strokeWidth={1.8}
              aria-hidden="true"
              className={regenerating ? "animate-spin" : ""}
            />
            Regenerar
          </button>
        </div>

        {items.length === 0 ? (
          <div className="flex flex-col items-center gap-1.5 rounded-surface border border-dashed border-border px-5 py-7 text-center">
            <p className="m-0 font-display text-heading-md font-bold text-fg">
              No tienes mercado esta semana.
            </p>
            <p className="m-0 font-body text-body-sm text-fg-muted">
              Regenéralo o agrega ítems manualmente.
            </p>
          </div>
        ) : (
          Object.entries(groups).map(([category, categoryItems]) => (
            <section key={category} className="flex flex-col gap-2">
              <h3 className="m-0 font-body text-eyebrow font-semibold uppercase leading-none tracking-[0.08em] text-fg-muted">
                {category.charAt(0).toUpperCase() + category.slice(1)}
              </h3>
              <div className="overflow-hidden rounded-surface border border-border bg-surface">
                {categoryItems.map((item) => (
                  <MarketItemCard
                    key={item.id}
                    item={item}
                    onToggleBought={toggleBought}
                    onDelete={(id) => setPendingDelete({ id, name: item.name })}
                  />
                ))}
              </div>
            </section>
          ))
        )}

        <AddMarketItemForm
          onAdd={handleAdd}
          baseFoods={baseFoods}
          existingNames={items.map((i) => i.name)}
        />
      </div>

      <ConfirmSheet
        open={pendingDelete !== null}
        onOpenChange={(open) => {
          if (!open) setPendingDelete(null);
        }}
        title="¿Eliminar del mercado?"
        description={`Se eliminará "${pendingDelete?.name ?? ""}" de tu lista del mercado. Esta acción no se puede revertir.`}
        confirmLabel={deleting ? "Eliminando…" : "Eliminar"}
        destructive
        isPending={deleting}
        onConfirm={handleConfirmDelete}
      />
    </MainLayout>
  );
}
