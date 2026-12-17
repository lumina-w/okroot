import { useState } from "react";
import {
  Trash2,
  ScanLine,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  RotateCcw,
} from "lucide-react";
import { Link } from "react-router-dom";

import { Skeleton, Button, Alert, ConfirmSheet, StickyBar } from "@/shared/ui";
import { useScanHistory } from "@/features/scanner/hooks/useScanHistory";
import { formatRecentDate } from "@/features/scanner/lib/formatRecentDate";
import { formatApiError } from "@/shared/api";
import { usePageTitle } from "@/shared/lib/usePageTitle";
import { getVerdictTheme } from "@/shared/lib/verdictTheme";

export default function ScanHistoryPage() {
  usePageTitle("Historial de escaneos");
  const [pendingDelete, setPendingDelete] = useState<{
    id: string | number;
    name: string;
  } | null>(null);
  const {
    scans,
    isLoading,
    isError,
    error,
    refetch,
    remove,
    isRemoving,
    hasNextPage,
    isFetchingNextPage,
    loadMore,
  } = useScanHistory();

  async function handleConfirmDelete() {
    if (!pendingDelete) return;
    await remove(pendingDelete.id);
    setPendingDelete(null);
  }

  return (
    <div className="screen min-h-dvh pb-8">
      <StickyBar
        left={
          <Link
            to="/scanner"
            className="inline-flex h-8 items-center gap-0.5 rounded-full border border-border bg-surface pl-1.5 pr-3 font-body text-eyebrow font-semibold leading-none tracking-normal text-accent-emphasis focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
          >
            <ChevronLeft size={16} strokeWidth={1.8} aria-hidden="true" />
            Escáner{scans.length > 0 ? ` · ${scans.length}` : ""}
          </Link>
        }
      />
      <header className="flex flex-col items-start gap-3 px-5 pt-4">
        <h1 className="m-0 font-display text-display-md font-extrabold text-fg">
          Historial
        </h1>
      </header>

      <div className="flex flex-col gap-4 px-5 pb-6 pt-4">
        {isLoading && (
          <div
            className="flex flex-col gap-2.5"
            role="status"
            aria-label="Cargando historial"
          >
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-[68px] w-full rounded-surface" />
            ))}
          </div>
        )}

        {!isLoading && isError && (
          <div className="flex flex-col gap-3">
            <Alert variant="destructive">
              {formatApiError(error, "No pudimos cargar tu historial.")}
            </Alert>
            <Button
              variant="secondary"
              onClick={refetch}
              icon={
                <RotateCcw size={16} strokeWidth={1.8} aria-hidden="true" />
              }
            >
              Reintentar
            </Button>
          </div>
        )}

        {!isLoading && !isError && scans.length === 0 && (
          <div className="flex flex-col items-center gap-3 rounded-surface border border-border bg-surface px-5 py-9 text-center">
            <span
              className="grid h-[52px] w-[52px] place-items-center rounded-control bg-accent-subtle text-action"
              aria-hidden="true"
            >
              <ScanLine size={24} strokeWidth={1.8} />
            </span>
            <p className="m-0 font-display text-[19px] font-bold text-fg">
              Todavía no escaneas nada
            </p>
            <p className="m-0 font-body text-body-sm text-fg-muted">
              Tus escaneos aparecerán aquí.
            </p>
            <Link
              to="/scanner"
              className="inline-flex h-12 items-center rounded-full bg-action px-[22px] font-body text-body-md font-semibold text-on-action transition-colors duration-200 hover:bg-action-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2"
            >
              Escanear ahora
            </Link>
          </div>
        )}

        <div className="flex flex-col gap-2.5">
          {scans.map((s) => {
            const cfg = getVerdictTheme(s.verdict);
            const name = s.productName?.trim() || "Producto sin nombre";
            return (
              <article
                key={s.id}
                className="flex items-center gap-1 rounded-surface border border-border bg-surface py-1.5 pl-3.5 pr-1.5"
              >
                <Link
                  to={`/scanner/history/${s.id}`}
                  className="flex min-w-0 flex-1 items-center gap-3 rounded-control py-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                >
                  <span
                    aria-hidden="true"
                    className="grid h-11 w-11 shrink-0 place-items-center rounded-surface font-body text-[16px] font-extrabold"
                    style={{ background: cfg.bg, color: cfg.fg }}
                  >
                    {cfg.mark}
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col gap-[5px]">
                    <span className="truncate font-body text-body-md font-semibold text-fg">
                      {name}
                    </span>
                    <span className="flex items-center gap-2">
                      <span
                        className="rounded-full px-[9px] py-[3px] font-body text-eyebrow font-semibold leading-none tracking-normal"
                        style={{ background: cfg.bg, color: cfg.fg }}
                      >
                        {cfg.label}
                      </span>
                      <span className="font-body text-[12.5px] text-fg-muted">
                        {formatRecentDate(s.createdAt ?? s.scannedAt)}
                      </span>
                    </span>
                  </span>
                  <ChevronRight
                    size={18}
                    strokeWidth={1.8}
                    className="shrink-0 text-border-strong"
                    aria-hidden="true"
                  />
                </Link>
                <button
                  type="button"
                  onClick={() => setPendingDelete({ id: s.id, name })}
                  disabled={isRemoving}
                  aria-label={`Eliminar escaneo de ${s.productName?.trim() || "producto"}`}
                  className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-border-strong transition-colors duration-150 hover:bg-danger-subtle hover:text-danger focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus disabled:opacity-50"
                >
                  <Trash2 size={17} strokeWidth={1.8} aria-hidden="true" />
                </button>
              </article>
            );
          })}
        </div>

        {hasNextPage && (
          <Button
            variant="secondary"
            onClick={loadMore}
            disabled={isFetchingNextPage}
            icon={<ChevronDown size={18} strokeWidth={1.8} aria-hidden="true" />}
          >
            {isFetchingNextPage ? "Cargando…" : "Cargar más"}
          </Button>
        )}
      </div>

      <ConfirmSheet
        open={pendingDelete !== null}
        onOpenChange={(open) => {
          if (!open) setPendingDelete(null);
        }}
        title="¿Eliminar escaneo?"
        description={`Se eliminará "${pendingDelete?.name ?? ""}" de tu historial. Esta acción no se puede revertir.`}
        confirmLabel={isRemoving ? "Eliminando…" : "Eliminar"}
        destructive
        isPending={isRemoving}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
