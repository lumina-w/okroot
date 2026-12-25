import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ChevronDown,
  ChevronRight,
  Crown,
  RotateCcw,
  Search,
  ShieldAlert,
} from "lucide-react";

import { useAuthStore } from "@/features/auth/stores/auth";
import { useAvoidFoods } from "@/features/scanner/hooks/useAvoidFoods";
import { VerdictBadge } from "@/features/scanner/components/VerdictBadge";
import { formatRecentDate } from "@/features/scanner/lib/formatRecentDate";
import type { AvoidVerdict } from "@/features/scanner/types/scanner";
import { useDebouncedValue } from "@/shared/hooks/useDebouncedValue";
import { useScanQuota } from "@/shared/hooks/useScanQuota";
import { formatApiError } from "@/shared/api";
import { purchasesEnabled } from "@/shared/lib/platform";
import { usePageTitle } from "@/shared/lib/usePageTitle";
import { getVerdictTheme } from "@/shared/lib/verdictTheme";
import {
  Alert,
  BackButton,
  Button,
  Input,
  Skeleton,
  StickyBar,
} from "@/shared/ui";

type AvoidFilter = "all" | AvoidVerdict;

const FILTER_OPTIONS: { id: AvoidFilter; label: string }[] = [
  { id: "all", label: "Todos" },
  { id: "no", label: "Evitar" },
  { id: "caution", label: "Precaución" },
];

export default function AvoidFoodsPage() {
  usePageTitle("Alimentos a evitar");
  const navigate = useNavigate();
  const { isPro: hasProPlan } = useScanQuota();
  // The plan is not saved on the device; the last known one is, on the user.
  const wasPro = useAuthStore((s) => s.user?.isPro ?? false);

  const [filter, setFilter] = useState<AvoidFilter>("all");
  const [query, setQuery] = useState("");
  const search = useDebouncedValue(query.trim());

  const {
    scans,
    counts,
    isLoading,
    isProRequired,
    isOffline,
    error,
    refetch,
    hasNextPage,
    isFetchingNextPage,
    loadMore,
  } = useAvoidFoods({
    verdict: filter === "all" ? undefined : filter,
    search,
    enabled: hasProPlan || wasPro,
  });
  const isPro = (hasProPlan || wasPro) && !isProRequired;
  const isListEmpty = counts?.all === 0;

  return (
    <div className="screen min-h-dvh pb-8">
      <StickyBar
        left={<BackButton to="/scanner" label="Escáner" />}
        right={
          !isPro ? (
            <span className="inline-flex items-center gap-1 rounded-control bg-action px-2.5 py-1 font-body text-eyebrow font-bold text-on-action shadow-sm">
              <Crown size={11} strokeWidth={2.2} aria-hidden="true" />
              Plan Pro
            </span>
          ) : undefined
        }
      />

      <header className="flex flex-col items-start gap-2 px-5 pt-4">
        <h1 className="m-0 font-display text-display-md font-extrabold text-fg">
          Alimentos a evitar
        </h1>
        <p className="m-0 font-body text-body-sm text-fg-muted">
          Productos que ya escaneaste y no te convienen, para recordar qué no
          comer cuando compres.
        </p>
      </header>

      <div className="flex flex-col gap-4 px-5 pb-6 pt-4">
        {!isPro ? (
          <div className="flex flex-col items-start gap-4 rounded-surface border border-border-accent bg-gradient-to-br from-accent-subtle via-surface to-accent-muted/60 p-5 shadow-raised">
            <span
              className="grid h-12 w-12 place-items-center rounded-control bg-action text-on-action shadow-sm"
              aria-hidden="true"
            >
              <Crown size={22} strokeWidth={1.8} />
            </span>
            <div className="flex flex-col gap-1.5">
              <h2 className="m-0 font-display text-heading-md font-bold text-fg">
                Función exclusiva de Plan Pro
              </h2>
              <p className="m-0 font-body text-body-sm text-fg-muted">
                Pásate a Pro para tener siempre a mano la lista filtrada y
                buscable de todos los alimentos con riesgo o ingredientes que te
                afectan.
              </p>
            </div>
            {purchasesEnabled() && (
              <Button
                variant="primary"
                onClick={() => navigate("/upgrade")}
                icon={<Crown size={18} strokeWidth={1.8} aria-hidden="true" />}
              >
                Mejorar a Pro
              </Button>
            )}
          </div>
        ) : (
          <>
            <div className="flex flex-col gap-3">
              <div className="relative">
                <Search
                  size={16}
                  strokeWidth={1.8}
                  aria-hidden="true"
                  className="pointer-events-none absolute left-3.5 top-1/2 z-10 -translate-y-1/2 text-fg-muted"
                />
                <Input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Buscar producto, marca o ingrediente..."
                  aria-label="Buscar en alimentos a evitar"
                  className="pl-10"
                />
              </div>

              <div
                role="group"
                aria-label="Filtrar por nivel"
                className="flex flex-wrap gap-2"
              >
                {FILTER_OPTIONS.map(({ id, label }) => {
                  const active = filter === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setFilter(id)}
                      className={[
                        "inline-flex h-9 items-center gap-1.5 rounded-control border-2 px-3.5 font-body text-label-md font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus",
                        active
                          ? "border-action bg-accent-subtle text-accent"
                          : "border-border bg-surface text-fg",
                      ].join(" ")}
                    >
                      <span>{label}</span>
                      {counts && (
                        <span className="font-body text-eyebrow opacity-80">
                          {counts[id]}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {isLoading && (
              <div
                className="flex flex-col gap-2.5"
                role="status"
                aria-label="Cargando alimentos a evitar"
              >
                {Array.from({ length: 4 }).map((_, i) => (
                  <Skeleton key={i} className="h-[74px] w-full rounded-surface" />
                ))}
              </div>
            )}

            {error && (
              <div className="flex flex-col gap-3">
                {isOffline ? (
                  <Alert variant="info">
                    Sin conexión. Necesitas internet para ver y buscar en tu
                    lista de alimentos a evitar.
                  </Alert>
                ) : (
                  <Alert variant="destructive">
                    {formatApiError(error, "No pudimos cargar tu lista.")}
                  </Alert>
                )}
                <Button
                  variant="secondary"
                  onClick={refetch}
                  icon={
                    <RotateCcw
                      size={16}
                      strokeWidth={1.8}
                      aria-hidden="true"
                    />
                  }
                >
                  Reintentar
                </Button>
              </div>
            )}

            {!isLoading && !error && scans.length === 0 && (
              <div className="flex flex-col items-center gap-3 rounded-surface border border-border bg-surface px-5 py-9 text-center">
                <span
                  className="grid h-[52px] w-[52px] place-items-center rounded-control bg-accent-subtle text-action"
                  aria-hidden="true"
                >
                  <ShieldAlert size={24} strokeWidth={1.8} />
                </span>
                <p className="m-0 font-display text-[19px] font-bold text-fg">
                  {isListEmpty
                    ? "Aún no tienes alimentos por evitar"
                    : "Sin resultados para tu búsqueda"}
                </p>
                <p className="m-0 font-body text-body-sm text-fg-muted">
                  {isListEmpty
                    ? "Cuando escanees un producto no apto o con precaución, aparecerá aquí automáticamente."
                    : "Prueba con otro nombre, marca o filtro."}
                </p>
                {isListEmpty && (
                  <Link
                    to="/scanner"
                    className="inline-flex h-12 items-center rounded-full bg-action px-[22px] font-body text-body-md font-semibold text-on-action transition-colors duration-200 hover:bg-action-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2"
                  >
                    Ir al escáner
                  </Link>
                )}
              </div>
            )}

            <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
              {scans.map((s) => {
                const tile = getVerdictTheme(s.verdict);
                const details = [
                  ...(s.triggeredConditions ?? []),
                  ...(s.hiddenIngredients ?? []),
                ].slice(0, 3);

                return (
                  <li key={s.id}>
                    <Link
                      to={`/scanner/history/${s.id}`}
                      className="flex items-center gap-3 rounded-surface border border-border bg-surface px-4 py-3.5 text-left transition-colors duration-150 hover:bg-canvas focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                    >
                      <span
                        aria-hidden="true"
                        className="grid h-10 w-10 shrink-0 place-items-center rounded-surface font-body text-[16px] font-extrabold"
                        style={{ background: tile.bg, color: tile.fg }}
                      >
                        {tile.mark}
                      </span>
                      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                        <span className="truncate font-body text-body-md font-semibold text-fg">
                          {s.productName?.trim() || "Producto sin nombre"}
                        </span>
                        <span className="truncate font-body text-label-md text-fg-muted">
                          {s.brand ? `${s.brand} · ` : ""}
                          {formatRecentDate(s.createdAt ?? s.scannedAt)}
                        </span>
                        {details.length > 0 && (
                          <span className="truncate font-body text-eyebrow font-medium normal-case tracking-normal text-danger">
                            {details.join(" · ")}
                          </span>
                        )}
                      </span>
                      <VerdictBadge verdict={s.verdict} />
                      <ChevronRight
                        size={16}
                        strokeWidth={1.8}
                        aria-hidden="true"
                        className="shrink-0 text-fg-muted"
                      />
                    </Link>
                  </li>
                );
              })}
            </ul>

            {hasNextPage && (
              <Button
                variant="secondary"
                onClick={loadMore}
                disabled={isFetchingNextPage}
                icon={
                  <ChevronDown size={18} strokeWidth={1.8} aria-hidden="true" />
                }
              >
                {isFetchingNextPage ? "Cargando…" : "Cargar más"}
              </Button>
            )}
          </>
        )}
      </div>
    </div>
  );
}
