import { useState } from "react";
import { Link } from "react-router-dom";
import { ChevronDown, Download, ListPlus, Plus } from "lucide-react";

import { Spinner, Button, Checkbox, BackButton, Alert, StickyBar } from "@/shared/ui";
import { AddItemForm } from "@/features/shopping/components/AddItemForm";
import {
  useAddIngredientsToList,
  type AddIngredientsResult,
} from "@/features/shopping/hooks/useAddIngredientsToList";
import { useShoppingList } from "@/shared/hooks/useShoppingList";
import { isApiError } from "@/shared/api";
import { usePageTitle } from "@/shared/lib/usePageTitle";

interface Notice {
  variant: "success" | "info" | "destructive";
  text: string;
}

const count = (n: number): string =>
  `${n} ingrediente${n === 1 ? "" : "s"}`;

function toNotice(r: AddIngredientsResult): Notice {
  const parts: string[] = [];
  if (r.added.length > 0)
    parts.push(`Agregamos ${count(r.added.length)} a tu lista.`);
  if (r.queued.length > 0)
    parts.push(
      `Sin conexión: ${count(r.queued.length)} se agregará${r.queued.length === 1 ? "" : "n"} cuando vuelva la red.`,
    );
  if (r.skipped.length > 0)
    parts.push(`Ya estaba${r.skipped.length === 1 ? "" : "n"} en tu lista: ${r.skipped.join(", ")}.`);
  if (r.failed.length > 0)
    parts.push(
      `No pudimos guardar: ${r.failed.join(", ")}. Lo intentaremos de nuevo.`,
    );
  const variant =
    r.failed.length > 0
      ? "destructive"
      : r.added.length > 0
        ? "success"
        : "info";
  return { variant, text: parts.join(" ") };
}

export default function ShoppingListPage() {
  usePageTitle("Lista de compras");
  const { shoppingList, shoppingListError, shoppingListQuery } =
    useShoppingList();
  const { addIngredients, isAdding, isReady, isListError } =
    useAddIngredientsToList();
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [notice, setNotice] = useState<Notice | null>(null);
  const [recipesOpen, setRecipesOpen] = useState(false);
  const [downloaded, setDownloaded] = useState(false);
  const [addOpen, setAddOpen] = useState(false);

  const selection = (shoppingList?.ingredients ?? []).filter((i) =>
    selected.has(i),
  );

  const toggle = (ing: string) => {
    setNotice(null);
    setSelected((prev) => {
      const next = new Set(prev);
      if (!next.delete(ing)) next.add(ing);
      return next;
    });
  };

  const handleAddSelected = async () => {
    setNotice(null);
    try {
      setNotice(toNotice(await addIngredients(selection)));
      setSelected(new Set());
    } catch {
      setNotice({
        variant: "destructive",
        text: "No pudimos agregar los ingredientes. Intenta de nuevo.",
      });
    }
  };

  const handleDownload = () => {
    if (!shoppingList || typeof document === "undefined") return;
    const csv =
      "ingrediente\n" +
      shoppingList.ingredients
        .map((i) => `"${i.replace(/"/g, '""')}"`)
        .join("\n") +
      "\n";
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "lista-de-compras.csv";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    setDownloaded(true);
    setTimeout(() => setDownloaded(false), 2000);
  };

  const errMsg =
    shoppingListError && isApiError(shoppingListError)
      ? shoppingListError.message
      : null;

  const ingredientsCount = shoppingList?.ingredients.length ?? 0;
  const recipesCount = shoppingList?.recipesIncluded.length ?? 0;

  return (
    <div className="screen min-h-dvh pb-[120px]">
      <StickyBar left={<BackButton to="/recipes" label="Recetas" />} />
      <div className="flex flex-col gap-[18px] px-5 pt-3">

        <div className="flex flex-col gap-2">
          <h1 className="m-0 font-display text-display-sm font-extrabold text-fg">
            Lista de compras
          </h1>
          {shoppingList && (
            <p className="m-0 font-body text-body-md text-fg-muted">
              {ingredientsCount} ingrediente
              {ingredientsCount === 1 ? "" : "s"} de tus {recipesCount} receta
              {recipesCount === 1 ? "" : "s"} favorita
              {recipesCount === 1 ? "" : "s"}.
            </p>
          )}
        </div>

        {shoppingListQuery.isLoading && (
          <div className="flex justify-center py-10">
            <Spinner size={32} />
          </div>
        )}

        {errMsg && <Alert variant="destructive">{errMsg}</Alert>}

        {shoppingList && shoppingList.ingredients.length === 0 && (
          <div className="flex flex-col items-center gap-2.5 rounded-surface border border-dashed border-border px-5 py-7 text-center">
            <span className="font-display text-heading-md font-bold text-fg">
              Marca recetas como favoritas
            </span>
            <span className="font-body text-body-sm text-fg-muted">
              Sus ingredientes aparecen aquí solos.
            </span>
            <Link
              to="/recipes"
              className="inline-flex h-11 items-center rounded-full bg-action px-[18px] font-body text-body-sm font-semibold text-on-action transition-colors duration-200 hover:bg-action-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2"
            >
              Ver recetas
            </Link>
          </div>
        )}

        {shoppingList && shoppingList.ingredients.length > 0 && (
          <div className="flex flex-col gap-3.5">
            <div className="flex items-center justify-between">
              <span className="font-body text-body-sm text-fg-muted">
                {selection.length} de {ingredientsCount} seleccionados
              </span>
              <Link
                to="/shopping-list"
                className="rounded-full font-body text-body-sm font-semibold text-action hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
              >
                Mi lista →
              </Link>
            </div>

            <ul className="m-0 list-none overflow-hidden rounded-surface border border-border bg-surface p-0">
              {shoppingList.ingredients.map((ing) => {
                return (
                  <li
                    key={ing}
                    className="border-b border-subtle last:border-b-0"
                  >
                    <label className="flex cursor-pointer items-center gap-3 bg-surface px-4 py-3.5">
                      <Checkbox
                        checked={selected.has(ing)}
                        disabled={isAdding}
                        onChange={() => toggle(ing)}
                        aria-label={`Seleccionar ${ing}`}
                      />
                      <span className="flex-1 font-body text-body-md text-fg">
                        {ing}
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>

            {notice && <Alert variant={notice.variant}>{notice.text}</Alert>}
            {isListError && !isReady && (
              <Alert variant="destructive">
                No pudimos cargar tu lista, así que no podemos agregar
                ingredientes por ahora.
              </Alert>
            )}

            <Button
              onClick={() => void handleAddSelected()}
              disabled={selection.length === 0 || !isReady || isAdding}
              aria-busy={isAdding}
              icon={<ListPlus size={18} strokeWidth={1.8} aria-hidden="true" />}
            >
              {isAdding ? "Agregando…" : "Agregar a mi lista"}
            </Button>

            <Button
              variant="secondary"
              onClick={handleDownload}
              aria-label="Descargar lista en CSV"
              icon={<Download size={18} strokeWidth={1.8} aria-hidden="true" />}
            >
              {downloaded ? "Descargada ✓" : "Descargar lista"}
            </Button>

            <div className="flex flex-col gap-2">
              <Button
                variant="secondary"
                onClick={() => setAddOpen((o) => !o)}
                aria-expanded={addOpen}
                icon={<Plus size={16} strokeWidth={2} aria-hidden="true" />}
              >
                Agregar item a mi lista
              </Button>
              {addOpen && <AddItemForm onAdded={() => setAddOpen(false)} />}
            </div>

            {shoppingList.recipesIncluded.length > 0 && (
              <section className="overflow-hidden rounded-surface border border-border bg-surface">
                <button
                  type="button"
                  onClick={() => setRecipesOpen((o) => !o)}
                  aria-expanded={recipesOpen}
                  className="flex w-full items-center justify-between px-[18px] py-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus"
                >
                  <span className="font-display text-[17px] font-bold text-fg">
                    Recetas incluidas ({recipesCount})
                  </span>
                  <ChevronDown
                    size={18}
                    color="var(--okroot-color-text-muted)"
                    strokeWidth={1.8}
                    aria-hidden="true"
                    className={`transition-transform duration-200 ${recipesOpen ? "rotate-180" : ""}`}
                  />
                </button>
                {recipesOpen && (
                  <ul className="m-0 list-none border-t border-subtle p-0">
                    {shoppingList.recipesIncluded.map((r) => (
                      <li
                        key={r.recipeId}
                        className="border-b border-subtle last:border-b-0"
                      >
                        <Link
                          to={`/recipes/${r.recipeId}`}
                          className="flex flex-col gap-[3px] px-[18px] py-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus"
                        >
                          <span className="font-body text-[14.5px] font-semibold text-fg">
                            {r.recipeName}
                          </span>
                          <span className="font-body text-[12.5px] text-fg-muted">
                            {r.ingredientsFromRecipe.join(", ")}
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
