import { Link } from "react-router-dom";

import { Skeleton, Alert } from "@/shared/ui";
import type { FavoritesShoppingList } from "@/features/insights/types/insights";

interface FavoritesShoppingListWidgetProps {
  list: FavoritesShoppingList | undefined;
  isLoading: boolean;
  isError: boolean;
}

const SHELL =
  "flex flex-col gap-3 rounded-surface border border-border bg-surface p-5";

export function FavoritesShoppingListWidget({
  list,
  isLoading,
  isError,
}: FavoritesShoppingListWidgetProps) {
  if (isLoading) {
    return (
      <div
        className={SHELL}
        role="status"
        aria-label="Cargando lista de compras"
      >
        <Skeleton className="h-4 w-1/2" />
        <Skeleton className="h-3 w-full" />
        <Skeleton className="h-3 w-3/4" />
      </div>
    );
  }

  if (isError) {
    return (
      <Alert variant="destructive">
        No pudimos cargar tu lista de compras.
      </Alert>
    );
  }

  const recipesCount = list?.recipesIncluded.length ?? 0;
  const ingredients = list?.ingredients ?? [];

  return (
    <div className={SHELL}>
      <div className="flex items-baseline justify-between">
        <h3 className="m-0 font-display text-heading-md font-bold text-fg">
          Lista de compras
        </h3>
        <Link
          to="/recipes/shopping-list"
          className="rounded-full font-body text-label-md font-semibold text-action hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
        >
          Ver lista
        </Link>
      </div>

      {ingredients.length === 0 ? (
        <p className="m-0 font-body text-label-md text-fg-muted">
          Todavía no tienes recetas favoritas con ingredientes pendientes.
        </p>
      ) : (
        <>
          <p className="m-0 font-body text-label-md text-fg-muted">
            De tus {recipesCount} receta{recipesCount === 1 ? "" : "s"} favorita
            {recipesCount === 1 ? "" : "s"}
          </p>
          <ul
            className="m-0 flex list-none flex-wrap gap-1.5 p-0"
            aria-label="Ingredientes"
          >
            {ingredients.map((ing) => (
              <li
                key={ing}
                className="rounded-full bg-accent-subtle px-2.5 py-[5px] font-body text-eyebrow font-semibold leading-none tracking-normal text-accent"
              >
                {ing}
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
