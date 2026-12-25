import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { http, HttpResponse } from "msw";

import { AddFoodSheet } from "@/features/diary/components/AddFoodSheet";
import type { MealEntry } from "@/features/diary/types/diary";
import { useScannerStore } from "@/features/scanner/stores/scanner";
import { API_BASE_URL } from "@/shared/api";
import { server } from "@/test/mocks/server";
import type { ScanResult, Verdict } from "@/shared/types";

const DATE = "2026-05-19";
const ENTRY: MealEntry = {
  id: 7,
  date: DATE,
  mealType: "lunch",
  foodName: "Arroz",
  quantity: 2,
  unit: "taza",
  estimatedCalories: 200,
  proteinG: "4.5",
  carbsG: "40.0",
  fatG: null,
  fiberG: "1.2",
  notes: "Con sal",
};

let posted: Record<string, unknown>[];
let patched: Record<string, unknown>[];

function renderSheet(entry?: MealEntry) {
  const onOpenChange = vi.fn();
  render(
    <QueryClientProvider
      client={
        new QueryClient({
          defaultOptions: {
            queries: { retry: false },
            mutations: { retry: false },
          },
        })
      }
    >
      <MemoryRouter>
        <AddFoodSheet
          open
          onOpenChange={onOpenChange}
          mealSlot="almuerzo"
          mealLabel="Almuerzo"
          date={DATE}
          entry={entry}
        />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return onOpenChange;
}

function seedScan(verdict: Verdict) {
  const scan = {
    id: 1,
    verdict,
    analysis_text: "",
    created_at: DATE,
    name: "Galletas",
    macros: { kcal: 120.5, protein: 3.25, carbs: 20, fat: 1 },
  } as ScanResult;
  useScannerStore.setState({ history: [scan] });
}

const input = (label: string) => screen.getByLabelText<HTMLInputElement>(label);

describe("AddFoodSheet", () => {
  beforeEach(() => {
    posted = [];
    patched = [];
    useScannerStore.setState({ history: [] });
    server.use(
      http.post(`${API_BASE_URL}/diary/entries/`, async ({ request }) => {
        const body = (await request.json()) as Record<string, unknown>;
        posted.push(body);
        return HttpResponse.json({ data: { id: 1, ...body } }, { status: 201 });
      }),
      http.patch(
        `${API_BASE_URL}/diary/entries/:id/`,
        async ({ request, params }) => {
          const body = (await request.json()) as Record<string, unknown>;
          patched.push(body);
          return HttpResponse.json({ data: { id: Number(params.id), ...body } });
        },
      ),
    );
  });

  it("prefills the exact stored values when editing", () => {
    renderSheet(ENTRY);
    expect(input("Nombre del alimento").value).toBe("Arroz");
    expect(input("Kcal").value).toBe("200");
    expect(input("Prot").value).toBe("4.5");
    expect(input("Carbs").value).toBe("40");
    expect(input("Grasa").value).toBe("");
    expect(screen.queryByRole("tab")).toBeNull();
  });

  it("sends only what changed, and null for a cleared value", async () => {
    const onOpenChange = renderSheet(ENTRY);
    fireEvent.change(input("Kcal"), { target: { value: "250" } });
    fireEvent.change(input("Carbs"), { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: "Guardar cambios" }));

    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(patched).toEqual([{ estimated_calories: 250, carbs_g: null }]);
  });

  it("closes without a request when nothing changed", async () => {
    const onOpenChange = renderSheet(ENTRY);
    fireEvent.click(screen.getByRole("button", { name: "Guardar cambios" }));
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(patched).toHaveLength(0);
  });

  it("rejects precision the API would refuse", async () => {
    renderSheet(ENTRY);
    fireEvent.change(input("Prot"), { target: { value: "4.55" } });
    fireEvent.click(screen.getByRole("button", { name: "Guardar cambios" }));
    expect(await screen.findByText("Valor inválido")).toBeInTheDocument();
    expect(patched).toHaveLength(0);
  });

  it("rounds a scan from the history before adding it", async () => {
    seedScan("ok");
    renderSheet();
    fireEvent.click(screen.getByRole("button", { name: /Galletas/ }));
    await waitFor(() => expect(posted).toHaveLength(1));
    expect(posted[0]).toMatchObject({
      estimated_calories: 121,
      protein_g: "3.3",
    });
  });

  it("asks before adding an unsuitable scan from the history", async () => {
    seedScan("no");
    renderSheet();
    fireEvent.click(screen.getByRole("button", { name: /Galletas/ }));
    expect(posted).toHaveLength(0);
    fireEvent.click(
      await screen.findByRole("button", { name: "Sí, registrar" }),
    );
    await waitFor(() => expect(posted).toHaveLength(1));
  });
});
