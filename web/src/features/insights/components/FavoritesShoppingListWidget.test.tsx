import { describe, it, expect } from "vitest";
import { render as rtlRender, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import type { ReactElement } from "react";

import { FavoritesShoppingListWidget } from "@/features/insights/components/FavoritesShoppingListWidget";

const render = (ui: ReactElement) =>
  rtlRender(<MemoryRouter>{ui}</MemoryRouter>);

describe("FavoritesShoppingListWidget", () => {
  it("shows a loading state", () => {
    render(
      <FavoritesShoppingListWidget
        list={undefined}
        isLoading={true}
        isError={false}
      />,
    );
    expect(
      screen.getByRole("status", { name: /Cargando lista de compras/ }),
    ).toBeDefined();
  });

  it("shows an error state", () => {
    render(
      <FavoritesShoppingListWidget
        list={undefined}
        isLoading={false}
        isError={true}
      />,
    );
    expect(screen.getByRole("alert")).toBeDefined();
  });

  it("shows an explicit empty state when there are no favorited recipes", () => {
    render(
      <FavoritesShoppingListWidget
        list={{ recipesIncluded: [], ingredients: [] }}
        isLoading={false}
        isError={false}
      />,
    );
    expect(
      screen.getByText(/Todavía no tienes recetas favoritas/),
    ).toBeDefined();
  });

  it("renders ingredients and the source recipe count", () => {
    render(
      <FavoritesShoppingListWidget
        list={{
          recipesIncluded: [
            { id: 1, name: "Avena nocturna" },
            { id: 2, name: "Ensalada de lentejas" },
          ],
          ingredients: ["80g avena", "1 taza leche"],
        }}
        isLoading={false}
        isError={false}
      />,
    );
    expect(screen.getByText(/De tus 2 recetas favoritas/)).toBeDefined();
    expect(screen.getByText("80g avena")).toBeDefined();
    expect(screen.getByText("1 taza leche")).toBeDefined();
  });

  it("uses the singular noun form for a single favorited recipe", () => {
    render(
      <FavoritesShoppingListWidget
        list={{
          recipesIncluded: [{ id: 1, name: "Avena nocturna" }],
          ingredients: ["80g avena"],
        }}
        isLoading={false}
        isError={false}
      />,
    );
    expect(screen.getByText("De tus 1 receta favorita")).toBeDefined();
  });
});
