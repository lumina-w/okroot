import { useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { Heart, ChevronLeft } from "lucide-react";

import { Alert, Button, Spinner, StickyBar } from "@/shared/ui";
import { MEAL_TYPE_LABEL } from "@/shared/lib/constants";
import { useRecipeDetail } from "@/features/recipes/hooks/useRecipeDetail";
import { AddToDiary } from "@/shared/ui/organisms/AddToDiary";
import { isApiError } from "@/shared/api";
import { useRejectedOps } from "@/shared/hooks/useRejectedOps";
import { usePageTitle } from "@/shared/lib/usePageTitle";
import { cn } from "@/shared/lib/utils";

const DIFFICULTY_LABEL = { easy: "Fácil", medium: "Media" } as const;

export default function RecetaDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const {
    recipe,
    isLoading,
    error,
    toggleFavorite,
    isTogglingFavorite,
    favoriteError,
  } = useRecipeDetail(id);
  const { rejected, dismiss } = useRejectedOps(
    "favorite",
    (op) => op.payload.recipe_id === recipe?.id,
  );
  const [dismissedError, setDismissedError] =
    useState<typeof favoriteError>(null);
  const favoriteFailed =
    rejected.length > 0 ||
    (favoriteError !== null && favoriteError !== dismissedError);

  usePageTitle(recipe?.name ?? "Receta");

  if (isLoading) {
    return (
      <div className="screen min-h-dvh flex items-center justify-center">
        <Spinner size={36} />
      </div>
    );
  }

  if (error || !recipe) {
    const msg =
      error && isApiError(error) ? error.message : "Receta no encontrada";
    return (
      <div className="screen min-h-dvh flex flex-col items-center justify-center gap-4 px-6">
        <p className="m-0 font-display text-heading-lg font-extrabold text-fg">
          {msg}
        </p>
        <Button
          onClick={() => navigate("/recipes")}
          fullWidth={false}
          icon={<ChevronLeft size={18} strokeWidth={1.8} aria-hidden="true" />}
        >
          Ver todas las recetas
        </Button>
      </div>
    );
  }

  const tags: string[] = [];
  if (recipe.isSinTacc) tags.push("Sin gluten");
  if (recipe.isSinLactosa) tags.push("Sin lactosa");
  if (recipe.isSinAzucar) tags.push("Sin azúcar");
  if (recipe.isBajoIg) tags.push("IG bajo");

  const CIRCLE =
    "grid h-11 w-11 place-items-center rounded-full bg-surface shadow-[0_2px_12px_rgb(59_15_94_/_0.1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus";
  const macroTiles = [
    { v: String(recipe.calories), l: "Kcal" },
    { v: String(Math.round(parseFloat(recipe.proteinG))), l: "Prot" },
    { v: String(Math.round(parseFloat(recipe.carbsG))), l: "Carbs" },
    { v: String(Math.round(parseFloat(recipe.fatG))), l: "Grasa" },
  ];
  const fiber = Math.round(parseFloat(recipe.fiberG));

  return (
    <div className="screen min-h-dvh pb-[120px]">
      <StickyBar
        className="-mb-[64px] border-transparent bg-transparent shadow-none backdrop-blur-none"
        left={
          <button
            type="button"
            onClick={() => navigate("/recipes")}
            aria-label="Volver a recetas"
            className={CIRCLE}
          >
            <ChevronLeft
              size={20}
              strokeWidth={1.8}
              color="var(--okroot-color-text-primary)"
              aria-hidden="true"
            />
          </button>
        }
        right={
          <button
            type="button"
            onClick={() => void toggleFavorite()}
            disabled={isTogglingFavorite}
            aria-label={
              recipe.isFavorited
                ? "Quitar de favoritos"
                : "Guardar en favoritos"
            }
            aria-pressed={recipe.isFavorited}
            className={cn(
              CIRCLE,
              "disabled:opacity-50",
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
        }
      />

      {favoriteFailed && (
        <Alert
          variant="destructive"
          placement="floating"
          onDismiss={() => {
            setDismissedError(favoriteError);
            dismiss();
          }}
        >
          No pudimos guardar el cambio en tus favoritas. Quedó como estaba.
        </Alert>
      )}

      {/* Hero */}
      <div
        className="relative h-[300px] overflow-hidden"
        style={{
          background:
            "repeating-linear-gradient(135deg, var(--okroot-color-accent-subtle) 0 14px, var(--okroot-color-accent-muted) 14px 28px)",
        }}
      >
        {recipe.imageUrl && (
          <img
            src={recipe.imageUrl}
            alt={recipe.name}
            className="absolute inset-0 h-full w-full object-cover"
            onError={(e) => {
              e.currentTarget.style.display = "none";
            }}
          />
        )}
      </div>

      <article
        aria-labelledby="recipe-title"
        className="relative -mt-7 flex flex-col gap-5 rounded-t-surface bg-canvas px-5 pt-[26px]"
      >
        <div className="flex flex-col gap-2.5">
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
            {recipe.requiresSpecialtyIngredients && (
              <li className="rounded-full bg-warning-subtle px-2.5 py-[5px] font-body text-eyebrow font-semibold leading-none tracking-normal text-warning">
                Ingredientes especiales
              </li>
            )}
          </ul>
          <h1
            id="recipe-title"
            className="m-0 font-display text-display-sm font-extrabold text-fg"
          >
            {recipe.name}
          </h1>
          <span className="font-body text-body-sm text-fg-muted">
            {MEAL_TYPE_LABEL[recipe.mealType]} ·{" "}
            {DIFFICULTY_LABEL[recipe.difficulty]} · {recipe.prepTimeMin} min
          </span>
          {recipe.description && (
            <p className="m-0 font-body text-body-sm text-fg-muted">
              {recipe.description}
            </p>
          )}
        </div>

        <div
          className="grid grid-cols-4 gap-1.5"
          aria-label="Macros por porción"
        >
          {macroTiles.map(({ v, l }) => (
            <div
              key={l}
              className="flex flex-col items-center gap-0.5 rounded-control border border-border bg-surface px-1 py-3"
            >
              <span className="font-display text-heading-md font-bold text-fg">
                {v}
              </span>
              <span className="font-body text-label-sm font-semibold uppercase tracking-[0.06em] text-fg-muted">
                {l}
              </span>
            </div>
          ))}
        </div>
        {Number.isFinite(fiber) && fiber > 0 && (
          <p className="-mt-3 m-0 font-body text-label-md text-fg-muted">
            Fibra: {fiber} g
          </p>
        )}

        {recipe.ingredients.length > 0 ? (
          <section
            aria-labelledby="ingredients-title"
            className="flex flex-col gap-2.5"
          >
            <h2
              id="ingredients-title"
              className="m-0 font-display text-heading-lg font-extrabold text-fg"
            >
              Ingredientes
            </h2>
            <ul className="m-0 list-none rounded-surface border border-border bg-surface px-[18px] py-1">
              {recipe.ingredients.map((ing, i) => (
                <li
                  key={i}
                  className="flex items-center gap-3 border-b border-subtle py-3 font-body text-[14.5px] text-fg last:border-b-0"
                >
                  <span
                    className="h-1.5 w-1.5 shrink-0 rounded-full bg-action"
                    aria-hidden="true"
                  />
                  {ing}
                </li>
              ))}
            </ul>
          </section>
        ) : (
          <div className="rounded-surface border border-border bg-surface px-[18px] py-3.5">
            <p className="m-0 font-body text-body-sm text-fg-muted">
              Los ingredientes estarán disponibles próximamente.
            </p>
          </div>
        )}

        {recipe.steps.length > 0 ? (
          <section
            aria-labelledby="steps-title"
            className="flex flex-col gap-2.5"
          >
            <h2
              id="steps-title"
              className="m-0 font-display text-heading-lg font-extrabold text-fg"
            >
              Preparación
            </h2>
            <ol className="m-0 flex list-none flex-col gap-2.5 p-0">
              {recipe.steps.map((step, i) => (
                <li key={i} className="flex items-start gap-3.5">
                  <span
                    className="w-7 shrink-0 pt-0.5 font-display text-[15px] font-extrabold text-action"
                    aria-label={`Paso ${i + 1}`}
                  >
                    {i + 1}
                  </span>
                  <span className="m-0 font-body text-body-md leading-[1.6] text-fg-soft">
                    {step}
                  </span>
                </li>
              ))}
            </ol>
          </section>
        ) : (
          <div className="rounded-surface border border-border bg-surface px-[18px] py-3.5">
            <p className="m-0 font-body text-body-sm text-fg-muted">
              Los pasos de preparación estarán disponibles próximamente.
            </p>
          </div>
        )}

        <AddToDiary
          key={recipe.id}
          suggested={recipe.mealType}
          meal={{
            foodName: recipe.name,
            estimatedCalories: recipe.calories,
            proteinG: recipe.proteinG,
            carbsG: recipe.carbsG,
            fatG: recipe.fatG,
            fiberG: recipe.fiberG,
            recipe: recipe.id,
          }}
        />
      </article>
    </div>
  );
}
