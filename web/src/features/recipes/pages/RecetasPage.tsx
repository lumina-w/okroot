import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Search,
  Heart,
  ShoppingCart,
  Info,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
} from "lucide-react";

import { MainLayout } from "@/shared/layout/MainLayout";
import { Header, Skeleton, Button, Alert } from "@/shared/ui";
import { RecommendedRecipes } from "@/features/recipes/components/RecommendedRecipes";
import { useRecipes } from "@/features/recipes/hooks/useRecipes";
import { isApiError } from "@/shared/api";
import { useRejectedOps } from "@/shared/hooks/useRejectedOps";
import { usePageTitle } from "@/shared/lib/usePageTitle";
import { cn } from "@/shared/lib/utils";
import type { MealType } from "@/shared/types";
import type {
  RecipeDifficulty,
  RecipeFilters,
} from "@/features/recipes/types/recipes";

const MEAL_OPTIONS: { value: MealType | ""; label: string }[] = [
  { value: "", label: "Todas" },
  { value: "breakfast", label: "Desayuno" },
  { value: "lunch", label: "Almuerzo" },
  { value: "dinner", label: "Cena" },
  { value: "snack", label: "Snack" },
];

const DIFFICULTY_OPTIONS: { value: RecipeDifficulty | ""; label: string }[] = [
  { value: "", label: "Cualquiera" },
  { value: "easy", label: "Fácil" },
  { value: "medium", label: "Media" },
];

const PREP_OPTIONS: { value: number; label: string }[] = [
  { value: 60, label: "Cualquiera" },
  { value: 15, label: "Hasta 15 min" },
  { value: 30, label: "Hasta 30 min" },
  { value: 45, label: "Hasta 45 min" },
];

const PROTEIN_OPTIONS: { value: number; label: string }[] = [
  { value: 0, label: "Cualquiera" },
  { value: 20, label: "≥ 20g" },
  { value: 35, label: "≥ 35g" },
  { value: 50, label: "≥ 50g" },
];

const DIFFICULTY_LABEL: Record<RecipeDifficulty, string> = {
  easy: "Fácil",
  medium: "Media",
};

const MEAL_LABEL: Record<MealType, string> = {
  breakfast: "Desayuno",
  lunch: "Almuerzo",
  dinner: "Cena",
  snack: "Snack",
};

interface ChipOption<T extends string | number> {
  value: T;
  label: string;
}

interface ChipGroupProps<T extends string | number> {
  options: ChipOption<T>[];
  value: T;
  onChange: (next: T) => void;
  label: string;
}

const CHIP_BASE =
  "h-[38px] shrink-0 rounded-control border px-4 font-body text-body-sm font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus";
const CHIP_ON = "border-action bg-action text-on-action";
const CHIP_OFF = "border-border bg-surface text-fg";

function ChipGroup<T extends string | number>({
  options,
  value,
  onChange,
  label,
}: ChipGroupProps<T>) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className="flex flex-wrap gap-1.5"
    >
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={`${String(o.value)}-${o.label}`}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(o.value)}
            className={cn(CHIP_BASE, active ? CHIP_ON : CHIP_OFF)}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

interface PillToggleProps {
  pressed: boolean;
  onChange: (next: boolean) => void;
  label: string;
}

function PillToggle({ pressed, onChange, label }: PillToggleProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={pressed}
      onClick={() => onChange(!pressed)}
      className={cn(CHIP_BASE, pressed ? CHIP_ON : CHIP_OFF)}
    >
      {label}
    </button>
  );
}

export default function RecetasPage() {
  usePageTitle("Recetas");
  const navigate = useNavigate();

  const [mealType, setMealType] = useState<MealType | "">("");
  const [difficulty, setDifficulty] = useState<RecipeDifficulty | "">("");
  const [minProtein, setMinProtein] = useState(0);
  const [maxPrep, setMaxPrep] = useState(60);
  const [bajoIg, setBajoIg] = useState(false);
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [localOnly, setLocalOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [query, setQuery] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);

  const filters: RecipeFilters = {
    page,
    ...(mealType ? { mealType } : {}),
    ...(difficulty ? { difficulty } : {}),
    ...(minProtein > 0 ? { minProtein } : {}),
    ...(maxPrep < 60 ? { maxPrep } : {}),
    ...(bajoIg ? { bajoIg: true } : {}),
    ...(favoritesOnly ? { favoritesOnly: true } : {}),
    ...(localOnly ? { localOnly: true } : {}),
  };

  const {
    recipes,
    count,
    hasNextPage,
    hasPrevPage,
    glycemicNote,
    isLoading,
    isFetching,
    error,
    isFromCache,
    setFavorite,
    isTogglingFavorite,
    favoriteError,
    clearFavoriteError,
  } = useRecipes(filters);

  const { rejected, dismiss } = useRejectedOps("favorite");

  const filtered = query
    ? recipes.filter((r) => r.name.toLowerCase().includes(query.toLowerCase()))
    : recipes;

  const errMsg = error && isApiError(error) ? error.message : null;

  const toggleFav = (id: number, isFav: boolean) => {
    if (isTogglingFavorite) return;
    void setFavorite(id, !isFav);
  };

  const clearFilters = () => {
    setMealType("");
    setDifficulty("");
    setMinProtein(0);
    setMaxPrep(60);
    setBajoIg(false);
    setFavoritesOnly(false);
    setLocalOnly(false);
    setQuery("");
    setPage(1);
  };

  const noneActive = !mealType && !bajoIg && !favoritesOnly;

  // `page` is always set; any other key is a filter.
  const isBrowsingAll =
    page === 1 && !query.trim() && Object.keys(filters).length === 1;

  return (
    <MainLayout>
      <Header eyebrow="Filtradas para tu perfil" title="Recetas" />

      <div className="flex flex-col gap-4 px-5 pt-4">
        {glycemicNote && (
          <div
            role="status"
            className="flex items-start gap-2 rounded-control bg-warning-subtle px-4 py-3 text-fg-soft"
          >
            <Info
              size={16}
              strokeWidth={1.8}
              className="mt-0.5 shrink-0"
              aria-hidden="true"
            />
            <p className="m-0 font-body text-body-sm">{glycemicNote}</p>
          </div>
        )}

        <div className="relative">
          <Search
            size={18}
            strokeWidth={1.8}
            aria-hidden="true"
            className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-fg-muted"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar receta…"
            aria-label="Buscar receta"
            className="h-[52px] w-full rounded-full border border-border bg-surface py-3 pl-11 pr-4 font-body text-body-md text-fg outline-none transition-colors duration-150 placeholder:text-fg-subtle focus:border-action"
          />
        </div>

        {/* Quick filters */}
        <div
          className="-mx-5 flex gap-1.5 overflow-x-auto px-5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          role="group"
          aria-label="Filtros rápidos"
        >
          <button
            type="button"
            aria-pressed={noneActive}
            onClick={() => {
              setMealType("");
              setBajoIg(false);
              setFavoritesOnly(false);
              setPage(1);
            }}
            className={cn(CHIP_BASE, noneActive ? CHIP_ON : CHIP_OFF)}
          >
            Todas
          </button>
          <button
            type="button"
            aria-pressed={favoritesOnly}
            onClick={() => {
              setFavoritesOnly((v) => !v);
              setPage(1);
            }}
            className={cn(CHIP_BASE, favoritesOnly ? CHIP_ON : CHIP_OFF)}
          >
            Favoritas
          </button>
          {MEAL_OPTIONS.filter((o) => o.value !== "").map((o) => {
            const active = mealType === o.value;
            return (
              <button
                key={o.value}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setMealType(active ? "" : o.value);
                  setPage(1);
                }}
                className={cn(CHIP_BASE, active ? CHIP_ON : CHIP_OFF)}
              >
                {o.label}
              </button>
            );
          })}
          <button
            type="button"
            aria-pressed={bajoIg}
            onClick={() => {
              setBajoIg((v) => !v);
              setPage(1);
            }}
            className={cn(CHIP_BASE, bajoIg ? CHIP_ON : CHIP_OFF)}
          >
            IG bajo
          </button>
        </div>

        <button
          type="button"
          onClick={() => setFiltersOpen((o) => !o)}
          aria-expanded={filtersOpen}
          className="self-start rounded-full px-1 font-body text-body-sm font-semibold text-action hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
        >
          {filtersOpen ? "Ocultar filtros" : "Más filtros"}
        </button>

        {filtersOpen && (
          <div className="flex flex-col gap-3.5 rounded-surface border border-border bg-surface p-5">
            <div className="flex flex-col gap-2">
              <span className="font-body text-label-md font-semibold text-fg-soft">
                Dificultad
              </span>
              <ChipGroup
                label="Dificultad"
                options={DIFFICULTY_OPTIONS}
                value={difficulty}
                onChange={(v) => {
                  setDifficulty(v);
                  setPage(1);
                }}
              />
            </div>

            <div className="flex flex-col gap-2">
              <span className="font-body text-label-md font-semibold text-fg-soft">
                Tiempo de preparación
              </span>
              <ChipGroup
                label="Tiempo máximo de preparación"
                options={PREP_OPTIONS}
                value={maxPrep}
                onChange={(v) => {
                  setMaxPrep(v);
                  setPage(1);
                }}
              />
            </div>

            <div className="flex flex-col gap-2">
              <span className="font-body text-label-md font-semibold text-fg-soft">
                Proteína mínima
              </span>
              <ChipGroup
                label="Proteína mínima"
                options={PROTEIN_OPTIONS}
                value={minProtein}
                onChange={(v) => {
                  setMinProtein(v);
                  setPage(1);
                }}
              />
            </div>

            <div className="flex flex-col gap-2">
              <span className="font-body text-label-md font-semibold text-fg-soft">
                Preferencias
              </span>
              <div className="flex flex-wrap gap-1.5">
                <PillToggle
                  pressed={localOnly}
                  onChange={(v) => {
                    setLocalOnly(v);
                    setPage(1);
                  }}
                  label="Solo locales"
                />
              </div>
            </div>
          </div>
        )}

        <div className="flex gap-2">
          <Link
            to="/recipes/shopping-list"
            className="flex h-11 flex-1 items-center justify-center gap-1.5 rounded-control bg-action font-body text-body-sm font-semibold text-on-action transition-transform duration-200 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2"
          >
            <ShoppingCart size={16} strokeWidth={1.8} aria-hidden="true" />
            Lista de compras
          </Link>
          <Link
            to="/shopping-list"
            className="flex h-11 flex-1 items-center justify-center rounded-control border border-border bg-surface font-body text-body-sm font-semibold text-fg transition-[border-color,transform] duration-200 hover:border-action active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
          >
            Mi lista
          </Link>
        </div>

        {isBrowsingAll && <RecommendedRecipes />}

        <p className="m-0 font-body text-label-md text-fg-muted" aria-live="polite">
          {count} receta{count !== 1 ? "s" : ""}{" "}
          {isFetching && "· actualizando…"}
        </p>

        {errMsg && <Alert variant="destructive">{errMsg}</Alert>}
        {isFromCache && (
          <Alert variant="info">
            Sin conexión. Ves las recetas guardadas en este dispositivo.
          </Alert>
        )}
        {(favoriteError || rejected.length > 0) && (
          <Alert
            variant="destructive"
            placement="floating"
            onDismiss={() => {
              clearFavoriteError();
              dismiss();
            }}
          >
            No pudimos guardar un cambio en tus favoritas. Quedaron como estaban.
          </Alert>
        )}

        {isLoading ? (
          <ul
            className="m-0 flex list-none flex-col gap-3.5 p-0"
            role="status"
            aria-label="Cargando recetas"
          >
            {Array.from({ length: 3 }).map((_, i) => (
              <li
                key={i}
                className="overflow-hidden rounded-surface border border-border bg-surface"
              >
                <Skeleton className="h-[132px] w-full rounded-none" />
                <div className="flex flex-col gap-2.5 px-[18px] pb-[18px] pt-4">
                  <Skeleton className="h-5 w-2/3" />
                  <Skeleton className="h-3.5 w-1/2" />
                  <Skeleton className="h-4 w-3/4" />
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <ul className="m-0 flex list-none flex-col gap-3.5 p-0">
            {filtered.map((recipe) => {
              const tags: string[] = [];
              if (recipe.isSinTacc) tags.push("Sin gluten");
              if (recipe.isSinLactosa) tags.push("Sin lactosa");
              if (recipe.isSinAzucar) tags.push("Sin azúcar");
              if (recipe.isBajoIg) tags.push("IG bajo");

              return (
                <li
                  key={recipe.id}
                  className="overflow-hidden rounded-surface border border-border bg-surface"
                >
                  <button
                    type="button"
                    onClick={() => navigate(`/recipes/${recipe.id}`)}
                    aria-label={`Ver receta ${recipe.name}`}
                    className="relative block h-[132px] w-full overflow-hidden border-none p-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus"
                    style={{
                      background:
                        "repeating-linear-gradient(135deg, var(--okroot-color-accent-subtle) 0 12px, var(--okroot-color-accent-muted) 12px 24px)",
                    }}
                  >
                    {recipe.imageUrl && (
                      <img
                        src={recipe.imageUrl}
                        alt=""
                        className="absolute inset-0 h-full w-full object-cover"
                        onError={(e) => {
                          e.currentTarget.style.display = "none";
                        }}
                      />
                    )}
                    <span className="absolute right-3 top-3 flex h-7 items-center rounded-full bg-surface px-2.5 font-body text-eyebrow font-semibold leading-none tracking-normal text-fg">
                      {recipe.prepTimeMin} min
                    </span>
                  </button>

                  <div className="flex flex-col gap-2.5 px-[18px] pb-[18px] pt-4">
                    <div className="flex items-start gap-2.5">
                      <button
                        type="button"
                        onClick={() => navigate(`/recipes/${recipe.id}`)}
                        className="flex flex-1 flex-col gap-[3px] rounded text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                      >
                        <h2 className="m-0 font-display text-[19px] font-bold leading-[1.15] tracking-[-0.02em] text-fg">
                          {recipe.name}
                        </h2>
                        <p className="m-0 font-body text-label-md text-fg-muted">
                          {MEAL_LABEL[recipe.mealType]} ·{" "}
                          {DIFFICULTY_LABEL[recipe.difficulty]} ·{" "}
                          {recipe.prepTimeMin} min
                        </p>
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleFav(recipe.id, recipe.isFavorited)}
                        disabled={isTogglingFavorite}
                        aria-label={
                          recipe.isFavorited
                            ? `Quitar ${recipe.name} de favoritos`
                            : `Guardar ${recipe.name} en favoritos`
                        }
                        aria-pressed={recipe.isFavorited}
                        className={cn(
                          "grid h-11 w-11 shrink-0 place-items-center rounded-full border border-border bg-surface",
                          "transition-[transform,color] duration-150 active:scale-90",
                          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus disabled:opacity-50",
                          recipe.isFavorited ? "text-action" : "text-fg-muted",
                        )}
                      >
                        <Heart
                          size={20}
                          strokeWidth={1.8}
                          aria-hidden="true"
                          fill={recipe.isFavorited ? "currentColor" : "none"}
                        />
                      </button>
                    </div>

                    <div
                      className="flex gap-4 font-body text-[12.5px] text-fg-muted"
                      aria-label="Información nutricional"
                    >
                      <span>
                        <strong className="font-display text-[16px] font-bold text-fg">
                          {recipe.calories}
                        </strong>{" "}
                        kcal
                      </span>
                      <span>
                        <strong className="font-display text-[16px] font-bold text-fg">
                          {Math.round(parseFloat(recipe.proteinG))}
                        </strong>{" "}
                        g prot
                      </span>
                      <span>
                        <strong className="font-display text-[16px] font-bold text-fg">
                          {Math.round(parseFloat(recipe.carbsG))}
                        </strong>{" "}
                        g carbs
                      </span>
                    </div>

                    {tags.length > 0 && (
                      <ul
                        className="m-0 flex list-none flex-wrap gap-1.5 p-0"
                        aria-label="Etiquetas"
                      >
                        {tags.map((tag) => (
                          <li
                            key={tag}
                            className="rounded-full bg-accent-subtle px-2.5 py-[5px] font-body text-eyebrow font-semibold leading-none tracking-normal text-accent"
                          >
                            {tag}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        {!isLoading && !error && filtered.length === 0 && (
          <div className="flex flex-col items-center gap-2.5 rounded-surface border border-dashed border-border px-5 py-7 text-center">
            <span className="font-display text-heading-md font-bold text-fg">
              {isFromCache
                ? "Nada guardado con ese filtro"
                : "Nada con ese filtro"}
            </span>
            <Button
              variant="secondary"
              fullWidth={false}
              onClick={clearFilters}
              className="h-[42px] px-[18px] text-body-sm"
              icon={<RotateCcw size={16} strokeWidth={1.8} aria-hidden="true" />}
            >
              Ver todas las recetas
            </Button>
          </div>
        )}

        {(hasPrevPage || hasNextPage) && (
          <div className="flex items-center justify-between gap-2">
            <Button
              variant="secondary"
              fullWidth={false}
              disabled={!hasPrevPage || isFetching}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              icon={<ChevronLeft size={16} strokeWidth={1.8} />}
              className="h-11 px-4 text-body-sm"
            >
              Anterior
            </Button>
            <span className="font-body text-label-md text-fg-muted">
              Página {page}
            </span>
            <Button
              variant="secondary"
              fullWidth={false}
              disabled={!hasNextPage || isFetching}
              onClick={() => setPage((p) => p + 1)}
              icon={<ChevronRight size={16} strokeWidth={1.8} aria-hidden="true" />}
              className="h-11 px-4 text-body-sm"
            >
              Siguiente
            </Button>
          </div>
        )}
      </div>
    </MainLayout>
  );
}
