import { useState } from "react";
import { useParams } from "react-router-dom";
import { Camera, Maximize2 } from "lucide-react";

import {
  Alert,
  BackButton,
  Card,
  Pill,
  Sheet,
  Spinner,
  StickyBar,
} from "@/shared/ui";
import { ComplementRecommendationList } from "@/features/scanner/components/ComplementRecommendationList";
import { IngredientExplanationList } from "@/features/scanner/components/IngredientExplanationList";
import { MacrosGrid } from "@/features/scanner/components/MacrosGrid";
import { VerdictBadge } from "@/features/scanner/components/VerdictBadge";
import { useScanDetail } from "@/features/scanner/hooks/useScanDetail";
import {
  buildConditionRows,
  ROW_MARK,
} from "@/features/scanner/lib/conditionRows";
import {
  formatScanRiskSummary,
  resolveIngredientDetails,
} from "@/features/scanner/lib/ingredientExplanations";
import { scanSummary } from "@/features/scanner/lib/scanSummary";
import { scanConfirmation, scanToMeal } from "@/shared/hooks/scanMeal";
import { AddToDiary } from "@/shared/ui/organisms/AddToDiary";
import { useAuthStore } from "@/features/auth/stores/auth";
import { usePageTitle } from "@/shared/lib/usePageTitle";

function formatDate(iso?: string): string {
  if (!iso) return "";
  try {
    return new Intl.DateTimeFormat("es-CO", {
      day: "numeric",
      month: "long",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(iso));
  } catch {
    return "";
  }
}

const MICRO_LABEL =
  "font-body text-eyebrow font-semibold uppercase leading-none tracking-[0.08em] text-fg-muted";

export default function ScanDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { scan, isLoading, isError } = useScanDetail(id);
  const user = useAuthStore((s) => s.user);
  const [photoOpen, setPhotoOpen] = useState(false);

  usePageTitle(scan?.productName ?? "Detalle del escaneo");

  if (isLoading) {
    return (
      <div className="screen flex min-h-dvh items-center justify-center">
        <Spinner size={36} />
      </div>
    );
  }

  if (isError || !scan) {
    return (
      <div className="screen flex min-h-dvh flex-col items-center justify-center gap-4 px-6">
        <p className="m-0 text-center font-display text-heading-lg font-extrabold text-fg">
          No pudimos cargar este escaneo
        </p>
        <BackButton to="/scanner/history" label="Historial" />
      </div>
    );
  }

  const rows = buildConditionRows(scan, {
    celiac: user?.isCeliaca,
    diabetes: user?.isDiabetica,
    lactose: user?.isLactosa,
  });
  const summary = scanSummary(scan);
  const ingredientExplanations = resolveIngredientDetails(scan);

  return (
    <div className="screen min-h-dvh pb-[120px]">
      <StickyBar left={<BackButton to="/scanner/history" label="Historial" />} />

      <article
        aria-labelledby="scan-title"
        className="flex flex-col gap-[18px] px-5 pt-3"
      >
        <div className="flex flex-col gap-2">
          <h1
            id="scan-title"
            className="m-0 font-display text-display-sm font-extrabold text-fg"
          >
            {scan.productName?.trim() || "Producto sin nombre"}
          </h1>
          {scan.brand && (
            <p className="m-0 font-body text-label-md text-fg-muted">{scan.brand}</p>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <VerdictBadge verdict={scan.verdict} />
            <Pill variant="eyebrow" className="whitespace-normal leading-snug">
              {formatScanRiskSummary(scan)}
            </Pill>
          </div>
          <span className="font-body text-body-sm text-fg-muted">
            {formatDate(scan.createdAt ?? scan.scannedAt)}
          </span>
        </div>

        {scan.thumbnailUrl ? (
          <button
            type="button"
            onClick={() => setPhotoOpen(true)}
            aria-label="Ampliar foto del escaneo"
            className="group relative overflow-hidden rounded-surface border border-border bg-surface text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            <img
              src={scan.thumbnailUrl}
              alt={`Foto de ${scan.productName?.trim() || "producto escaneado"}`}
              className="block h-[210px] w-full object-cover"
            />
            <span className="pointer-events-none absolute right-3 bottom-3 inline-flex items-center gap-1.5 rounded-control bg-accent/85 px-3 py-1 font-body text-eyebrow font-semibold text-on-action backdrop-blur-xs">
              <Maximize2 size={12} aria-hidden="true" />
              Ver foto
            </span>
          </button>
        ) : (
          <div
            className="flex flex-col items-center justify-center gap-2 rounded-surface border border-dashed border-border bg-subtle/60 px-5 py-7 text-center"
          >
            <div className="grid h-11 w-11 place-items-center rounded-full bg-surface text-fg-muted shadow-raised">
              <Camera size={20} strokeWidth={1.8} aria-hidden="true" />
            </div>
            <p className="m-0 font-body text-body-sm font-semibold text-fg-soft">
              Este escaneo no tiene foto guardada
            </p>
          </div>
        )}

        {summary && (
          <Card padding="px-[18px] py-4">
            <p className="m-0 whitespace-pre-line font-body text-body-md leading-[1.6] text-fg-soft">
              {summary}
            </p>
          </Card>
        )}

        {rows.length > 0 && (
          <Card
            as="ul"
            padding="px-[18px] py-1"
            className="m-0 list-none"
            aria-label="Condiciones"
          >
            {rows.map((row) => {
              const m = ROW_MARK[row.state];
              return (
                <li
                  key={row.key}
                  className="flex items-center gap-3 border-b border-subtle py-3 last:border-b-0"
                >
                  <span
                    aria-hidden="true"
                    className="grid h-[30px] w-[30px] shrink-0 place-items-center rounded-full font-body text-body-sm font-extrabold"
                    style={{ background: m.bg, color: m.fg }}
                  >
                    {m.mark}
                  </span>
                  <span className="flex flex-1 flex-col gap-px">
                    <span className="font-body text-body-md font-semibold text-fg">
                      {row.label}
                    </span>
                    <span className="font-body text-label-md text-fg-muted">
                      {row.detail}
                    </span>
                  </span>
                </li>
              );
            })}
          </Card>
        )}

        {scan.crossContaminationWarning && (
          <Alert variant="info">
            Posible contaminación cruzada en la elaboración.
          </Alert>
        )}

        <IngredientExplanationList items={ingredientExplanations} />

        {scan.hiddenIngredients &&
          scan.hiddenIngredients.length > 0 &&
          ingredientExplanations.length === 0 && (
            <div className="flex flex-col gap-2">
              <span className={MICRO_LABEL}>Ingredientes detectados</span>
              <ul className="m-0 flex list-none flex-wrap gap-1.5 p-0">
                {scan.hiddenIngredients.map((h) => (
                  <li key={h}>
                    <Pill variant="condition">{h}</Pill>
                  </li>
                ))}
              </ul>
            </div>
          )}

        <ComplementRecommendationList
          details={scan.complementDetails}
          fallbackNames={scan.suggestedComplements}
        />

        <MacrosGrid macros={scan.macros} tone="white" />

        {scan.macros && (
          <AddToDiary
            key={scan.id}
            meal={scanToMeal(scan.productName, scan.macros)}
            confirmation={scanConfirmation(scan.verdict)}
          />
        )}
      </article>

      {scan.thumbnailUrl && (
        <Sheet
          open={photoOpen}
          onOpenChange={setPhotoOpen}
          title={scan.productName?.trim() || "Foto del escaneo"}
        >
          <img
            src={scan.thumbnailUrl}
            alt={`Foto completa de ${scan.productName?.trim() || "producto escaneado"}`}
            className="max-h-[70dvh] w-full rounded-control object-contain bg-subtle"
          />
        </Sheet>
      )}
    </div>
  );
}
