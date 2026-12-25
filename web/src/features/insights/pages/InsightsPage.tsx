import { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

import { MainLayout } from "@/shared/layout/MainLayout";
import { Header, Skeleton, SkeletonCard, Alert } from "@/shared/ui";
import { AlertBanner } from "@/features/insights/components/AlertBanner";
import { WeeklyChart } from "@/features/insights/components/WeeklyChart";
import { StreakWidget } from "@/features/insights/components/StreakWidget";
import { WaterLogWidget } from "@/features/insights/components/WaterLogWidget";
import { GlycemicWidget } from "@/features/insights/components/GlycemicWidget";
import { FavoritesShoppingListWidget } from "@/features/insights/components/FavoritesShoppingListWidget";
import { useInsights } from "@/features/insights/hooks/useInsights";
import { useFavoritesShoppingList } from "@/features/insights/hooks/useFavoritesShoppingList";
import { useStaggerReveal } from "@/shared/hooks/useStaggerReveal";
import { useAuthStore } from "@/features/auth/stores/auth";
import { formatApiError } from "@/shared/api";
import { addDaysIso, isCurrentWeek, mondayOfIso } from "@/shared/lib/dateUtils";
import { usePageTitle } from "@/shared/lib/usePageTitle";

function formatRange(from?: string, to?: string): string {
  if (!from || !to) return "";
  try {
    const fmt = new Intl.DateTimeFormat("es-CO", {
      day: "numeric",
      month: "short",
    });
    return `${fmt.format(new Date(`${from}T00:00:00`))} – ${fmt.format(new Date(`${to}T00:00:00`))}`;
  } catch {
    return `${from} – ${to}`;
  }
}

function weekLabel(anchor: string): string {
  const start = anchor;
  const end = addDaysIso(anchor, 6);
  return formatRange(start, end);
}

function relativeWeekLabel(anchor: string): string {
  const todayMonday = mondayOfIso();
  const a = new Date(`${anchor}T00:00:00`).getTime();
  const t = new Date(`${todayMonday}T00:00:00`).getTime();
  const diffWeeks = Math.round((t - a) / (7 * 24 * 60 * 60 * 1000));
  if (diffWeeks === 0) return "Esta semana";
  if (diffWeeks === 1) return "Semana pasada";
  return `Hace ${diffWeeks} semanas`;
}

export default function InsightsPage() {
  usePageTitle("Tu semana");
  const user = useAuthStore((s) => s.user);

  const [weekAnchor, setWeekAnchor] = useState<string>(() => mondayOfIso());

  const {
    weekly,
    streak,
    glycemic,
    water,
    updateWater,
    isUpdatingWater,
    isLoading,
    error,
    glycemicForbidden,
    weeklyQuery,
  } = useInsights(weekAnchor);
  const isFetching = weeklyQuery.isFetching;

  const {
    list: favoritesShoppingList,
    isLoading: isLoadingFavoritesShoppingList,
    isError: isFavoritesShoppingListError,
  } = useFavoritesShoppingList();

  const isCurrent = isCurrentWeek(weekAnchor);
  const goPrev = () => setWeekAnchor((a) => addDaysIso(a, -7));
  const goNext = () => {
    if (isCurrent) return;
    setWeekAnchor((a) => {
      const next = addDaysIso(a, 7);
      return isCurrentWeek(next) ? mondayOfIso() : next;
    });
  };
  const goCurrent = () => setWeekAnchor(mondayOfIso());

  const isDiabetica = Boolean(user?.isDiabetica);
  const calorieTarget = user?.dailyCalorieTarget ?? null;

  const errMsg = error
    ? formatApiError(error, "No se pudieron cargar tus estadísticas.")
    : null;

  // Subtle staggered entrance for the metric cards; re-runs per week change.
  const metricsRef = useStaggerReveal<HTMLDivElement>([
    weekAnchor,
    Boolean(weekly),
  ]);

  const fmtInt = (n: number) => Math.round(n).toLocaleString("es-CO");

  return (
    <MainLayout>
      <Header
        eyebrow={`${relativeWeekLabel(weekAnchor)} · ${weekLabel(weekAnchor)}`}
        title="Tu semana"
      />

      <div className="flex flex-col gap-4 px-5 pb-6 pt-4">
        <div
          className="flex flex-col gap-2 rounded-full border border-border bg-surface p-1.5"
          aria-label="Navegación de semanas"
        >
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={goPrev}
              disabled={isFetching}
              aria-label="Semana anterior"
              className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-fg transition-colors duration-150 hover:bg-accent-subtle disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
            >
              <ChevronLeft size={18} strokeWidth={1.8} aria-hidden="true" />
            </button>

            <div
              className="flex min-w-0 flex-col items-center text-center"
              aria-live="polite"
            >
              <span className="font-display text-heading-md font-bold leading-tight text-fg">
                {weekLabel(weekAnchor)}
              </span>
              <span className="font-body text-label-md text-fg-muted">
                {relativeWeekLabel(weekAnchor)}
              </span>
            </div>

            <button
              type="button"
              onClick={goNext}
              disabled={isCurrent || isFetching}
              aria-label="Semana siguiente"
              className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-fg transition-colors duration-150 hover:bg-accent-subtle disabled:cursor-not-allowed disabled:opacity-30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
            >
              <ChevronRight size={18} strokeWidth={1.8} aria-hidden="true" />
            </button>
          </div>
          {!isCurrent && (
            <button
              type="button"
              onClick={goCurrent}
              disabled={isFetching}
              className="self-center rounded-full px-2 pb-1 font-body text-label-md font-semibold text-action hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
            >
              Ir a esta semana
            </button>
          )}
        </div>

        {isLoading && (
          <div
            className="flex flex-col gap-4"
            role="status"
            aria-label="Cargando insights"
          >
            <div className="grid grid-cols-2 gap-2.5">
              {Array.from({ length: 6 }).map((_, i) => (
                <SkeletonCard key={i} />
              ))}
            </div>
            <Skeleton className="h-52 w-full rounded-surface" />
          </div>
        )}

        {errMsg && <Alert variant="destructive">{errMsg}</Alert>}

        {weekly && (
          <>
            <AlertBanner alerts={weekly.alerts} skinAlert={weekly.skinAlert} />

            <WeeklyChart days={weekly.days} calorieTarget={calorieTarget} />

            <div ref={metricsRef} className="grid grid-cols-2 gap-2.5">
              <StatCard
                label="Promedio"
                value={fmtInt(weekly.avgCalories)}
                sub={
                  calorieTarget !== null
                    ? `kcal al día · meta ${calorieTarget}`
                    : "kcal al día"
                }
                extra={
                  calorieTarget !== null && weekly.daysOnTargetCalories !== null
                    ? `${weekly.daysOnTargetCalories} de 7 días en meta`
                    : undefined
                }
              />
              <StatCard
                label="Proteína"
                value={`${fmtInt(weekly.avgProtein)} g`}
                sub={
                  weekly.daysOnTargetProtein !== null
                    ? `${weekly.daysOnTargetProtein} de 7 días en meta`
                    : "promedio diario"
                }
              />
              <StatCard
                label="Carbohidratos"
                value={`${fmtInt(weekly.avgCarbs)} g`}
                sub="promedio diario"
              />
              <StatCard
                label="Grasa"
                value={`${fmtInt(weekly.avgFat)} g`}
                sub="promedio diario"
              />
              <StatCard
                label="Fibra"
                value={`${fmtInt(weekly.avgFiber)} g`}
                sub="promedio diario"
              />
              <StatCard
                label="Días registrados"
                value={`${weekly.daysLogged}/7`}
                sub={
                  weekly.avgGlucose != null
                    ? `${Math.round(weekly.avgGlucose)} mg/dl de glucosa`
                    : "esta semana"
                }
              />
            </div>
          </>
        )}

        <StreakWidget streak={streak} />

        <WaterLogWidget
          water={water}
          onGlassesChange={updateWater}
          isUpdating={isUpdatingWater}
        />

        {isDiabetica && glycemic && !glycemicForbidden && (
          <GlycemicWidget glycemic={glycemic} />
        )}

        {isDiabetica && glycemicForbidden && (
          <div className="rounded-surface border border-border bg-surface p-5">
            <p className="m-0 font-body text-body-sm text-fg-muted">
              Datos glucémicos no disponibles. Verifica tu perfil.
            </p>
          </div>
        )}

        <FavoritesShoppingListWidget
          list={favoritesShoppingList}
          isLoading={isLoadingFavoritesShoppingList}
          isError={isFavoritesShoppingListError}
        />
      </div>
    </MainLayout>
  );
}

interface StatCardProps {
  label: string;
  value: string;
  sub: string;
  extra?: string;
}

function StatCard({ label, value, sub, extra }: StatCardProps) {
  return (
    <div className="flex flex-col gap-1 rounded-surface border border-border bg-surface px-[18px] py-4">
      <span className="font-body text-eyebrow font-semibold uppercase leading-none tracking-[0.06em] text-fg-muted">
        {label}
      </span>
      <span className="font-display text-[28px] font-extrabold tracking-[-0.04em] text-fg">
        {value}
      </span>
      <span className="font-body text-[12.5px] text-fg-muted">{sub}</span>
      {extra && (
        <span className="font-body text-[12.5px] text-fg-muted">{extra}</span>
      )}
    </div>
  );
}
