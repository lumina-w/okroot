import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

import { ScanResultCard } from "@/features/scanner/components/ScanResultCard";
import type { ScanResultDomain } from "@/features/scanner/types/scanner";

function makeResult(overrides: Partial<ScanResultDomain> = {}): ScanResultDomain {
  return {
    id: 1,
    verdict: "no",
    riskLevel: "contains",
    analysisText: "Contiene gluten.",
    triggeredConditions: ["celiac"],
    productName: "Galletas de arroz",
    brand: "Marca X",
    ...overrides,
  };
}

describe("ScanResultCard", () => {
  it("renders product name, brand and analysis text", () => {
    render(<ScanResultCard result={makeResult()} onRescan={vi.fn()} />);
    expect(screen.getByText("Galletas de arroz")).toBeDefined();
    expect(screen.getByText("Marca X")).toBeDefined();
    expect(screen.getByText("Contiene gluten.")).toBeDefined();
  });

  it("falls back to a placeholder product name", () => {
    render(
      <ScanResultCard
        result={makeResult({ productName: null })}
        onRescan={vi.fn()}
      />,
    );
    expect(screen.getByText("Producto sin nombre")).toBeDefined();
  });

  it("shows the unknown-verdict fallback copy when analysisText is empty", () => {
    render(
      <ScanResultCard
        result={makeResult({ verdict: "unknown", analysisText: "" })}
        onRescan={vi.fn()}
      />,
    );
    expect(screen.getByText(/No pudimos leer la etiqueta/)).toBeDefined();
  });

  it("renders triggered condition pills", () => {
    render(
      <ScanResultCard
        result={makeResult({ triggeredConditions: ["celiac", "lactosa"] })}
        onRescan={vi.fn()}
      />,
    );
    expect(screen.getByText("Celiaquía")).toBeDefined();
    expect(screen.getByText("Intolerancia a la lactosa")).toBeDefined();
  });

  it("shows the cross-contamination warning when present", () => {
    render(
      <ScanResultCard
        result={makeResult({ crossContaminationWarning: true })}
        onRescan={vi.fn()}
      />,
    );
    expect(
      screen.getByText(/Posible contaminación cruzada/),
    ).toBeDefined();
  });

  it("renders macros via MacrosGrid when present", () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <ScanResultCard
          result={makeResult({
            macros: { kcal: 120, protein: 3, carbs: 20, fat: 2 },
          })}
          onRescan={vi.fn()}
        />
      </QueryClientProvider>,
    );
    expect(screen.getByLabelText("Macros estimados")).toBeDefined();
    expect(
      screen.getByRole("button", { name: "Agregar al diario" }),
    ).toBeDefined();
  });

  it("does not offer the diary without macros", () => {
    render(<ScanResultCard result={makeResult()} onRescan={vi.fn()} />);
    expect(
      screen.queryByRole("button", { name: "Agregar al diario" }),
    ).toBeNull();
  });

  it("renders hidden ingredients and suggested complements", () => {
    render(
      <ScanResultCard
        result={makeResult({
          hiddenIngredients: ["trazas de soja"],
          ingredientDetails: [
            {
              ingredient: "trazas de soja",
              condition: "Celiaquía",
              why: "Riesgo de contaminación cruzada con trigo en planta.",
              detectedAs: "Advertencia 'Puede contener derivados de soja y trigo' al pie de la etiqueta.",
            },
          ],
          suggestedComplements: ["arroz integral"],
        })}
        onRescan={vi.fn()}
      />,
    );
    expect(screen.getAllByText("trazas de soja").length).toBeGreaterThanOrEqual(1);
    expect(
      screen.getByText(/Riesgo de contaminación cruzada con trigo/),
    ).toBeDefined();
    expect(
      screen.getByText(/Puede contener derivados de soja y trigo/),
    ).toBeDefined();
    expect(screen.getByText("arroz integral")).toBeDefined();
  });

  it("renders Claude's structured conditionEvaluations and complementDetails directly", () => {
    render(
      <ScanResultCard
        result={makeResult({
          verdict: "needs_complement",
          riskLevel: "needs_complement",
          conditionEvaluations: [
            {
              condition: "celiac",
              state: "ok",
              detail: "Libre de TACC verificado en el envase.",
            },
            {
              condition: "lactose",
              state: "ok",
              detail: "Sin leche ni derivados lácteos declarados.",
            },
            {
              condition: "diabetes",
              state: "caution",
              detail: "26 g de carbohidratos rápidos con solo 0,5 g de fibra.",
            },
          ],
          complementDetails: [
            {
              complement: "Aguacate · 1/4 unidad",
              why: "Aporta grasa monoinsaturada y fibra que modulan la curva de glucosa.",
            },
          ],
        })}
        onRescan={vi.fn()}
      />,
    );
    expect(
      screen.getByText("Libre de TACC verificado en el envase."),
    ).toBeDefined();
    expect(
      screen.getByText("Sin leche ni derivados lácteos declarados."),
    ).toBeDefined();
    expect(screen.getByText("Aguacate · 1/4 unidad")).toBeDefined();
    expect(
      screen.getByText(/Aporta grasa monoinsaturada y fibra/),
    ).toBeDefined();
  });

  it("calls onRescan when 'Nuevo escaneo' is clicked", () => {
    const onRescan = vi.fn();
    render(<ScanResultCard result={makeResult()} onRescan={onRescan} />);
    fireEvent.click(screen.getByText("Nuevo escaneo"));
    expect(onRescan).toHaveBeenCalledOnce();
  });
});
