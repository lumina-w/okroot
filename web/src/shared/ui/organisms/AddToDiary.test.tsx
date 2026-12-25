import { beforeEach, describe, expect, it } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { http, HttpResponse } from "msw";

import { AddToDiary } from "@/shared/ui/organisms/AddToDiary";
import { scanConfirmation } from "@/shared/hooks/scanMeal";
import { API_BASE_URL } from "@/shared/api";
import { server } from "@/test/mocks/server";
import type { Verdict } from "@/shared/types";

let posted: Record<string, unknown>[];
let status: number;

function renderFor(verdict: Verdict) {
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
      <AddToDiary
        meal={{ foodName: "Pan", estimatedCalories: 120 }}
        suggested="dinner"
        confirmation={scanConfirmation(verdict)}
      />
    </QueryClientProvider>,
  );
  fireEvent.click(screen.getByRole("button", { name: "Agregar al diario" }));
}

describe("AddToDiary", () => {
  beforeEach(() => {
    posted = [];
    status = 201;
    server.use(
      http.post(`${API_BASE_URL}/diary/entries/`, async ({ request }) => {
        const body = (await request.json()) as Record<string, unknown>;
        posted.push(body);
        return status === 201
          ? HttpResponse.json({ data: { id: 1, ...body } }, { status })
          : HttpResponse.json({ error: "No disponible" }, { status });
      }),
    );
  });

  it("logs the food in the chosen meal", async () => {
    renderFor("ok");
    fireEvent.click(screen.getByRole("button", { name: "Almuerzo" }));

    expect(await screen.findByText("Agregado a Almuerzo")).toBeInTheDocument();
    expect(posted).toHaveLength(1);
    expect(posted[0]).toMatchObject({
      meal_type: "lunch",
      food_name: "Pan",
      estimated_calories: 120,
    });
  });

  it.each(["no", "caution", "unknown"] as const)(
    "asks before opening the picker for %s",
    async (verdict) => {
      renderFor(verdict);
      expect(screen.queryByRole("button", { name: "Almuerzo" })).toBeNull();

      fireEvent.click(screen.getByRole("button", { name: "Sí, registrar" }));
      fireEvent.click(await screen.findByRole("button", { name: "Almuerzo" }));
      await waitFor(() => expect(posted).toHaveLength(1));
    },
  );

  it("adds nothing when the confirmation is cancelled", () => {
    renderFor("no");
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(screen.queryByRole("button", { name: "Almuerzo" })).toBeNull();
    expect(posted).toHaveLength(0);
  });

  it("shows the error in the picker and does not report success", async () => {
    status = 400;
    renderFor("ok");
    fireEvent.click(screen.getByRole("button", { name: "Almuerzo" }));
    expect(await screen.findByText("No disponible")).toBeInTheDocument();
    expect(screen.queryByText(/Agregado a/)).toBeNull();
  });
});
