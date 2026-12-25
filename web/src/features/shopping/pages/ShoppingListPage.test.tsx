import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { http, HttpResponse } from "msw";

import ShoppingListPage from "@/features/shopping/pages/ShoppingListPage";
import { API_BASE_URL } from "@/shared/api";
import { syncManager } from "@/shared/sync/SyncManager";
import { getPendingOps } from "@/shared/db/db";
import { server } from "@/test/mocks/server";
import { signIn } from "@/test/offline";

/** Only the browser's verdict: the mocked API still answers. */
const setOnline = (online: boolean) =>
  window.dispatchEvent(new Event(online ? "online" : "offline"));

interface SentOp {
  type: string;
  idempotency_key: string;
  payload: Record<string, unknown>;
}

let batches: SentOp[][];
let rejected: string[];

function renderPage() {
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <MemoryRouter>
        <ShoppingListPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

async function select(...names: string[]) {
  for (const name of names)
    fireEvent.click(await screen.findByLabelText(`Seleccionar ${name}`));
}

async function addSelected() {
  const button = screen.getByRole("button", { name: "Agregar a mi lista" });
  await waitFor(() => expect(button).toBeEnabled());
  fireEvent.click(button);
}

afterEach(() => setOnline(true));

describe("ShoppingListPage", () => {
  beforeEach(() => {
    signIn();
    batches = [];
    rejected = [];
    syncManager.cancelScheduledRetries();
    server.use(
      http.get(`${API_BASE_URL}/recipes/shopping-list/`, () =>
        HttpResponse.json({
          data: {
            ingredients: ["Arroz", "Tomate", "Leche"],
            recipes_included: [],
          },
        }),
      ),
      http.get(`${API_BASE_URL}/recipes/shopping-list/items/`, () =>
        HttpResponse.json({
          data: {
            items: [
              {
                id: 1,
                name: "ARROZ",
                quantity: "1.00",
                unit: "kg",
                category: "granos",
                bought: false,
              },
            ],
          },
        }),
      ),
      http.post(`${API_BASE_URL}/sync/batch/`, async ({ request }) => {
        const { operations } = (await request.json()) as {
          operations: SentOp[];
        };
        batches.push(operations);
        const indexed = operations.map((op, index) => ({
          index,
          name: String(op.payload.name),
        }));
        return HttpResponse.json({
          data: {
            synced: indexed
              .filter((o) => !rejected.includes(o.name))
              .map(({ index }) => ({ index, result: { id: 100 + index } })),
            failed: indexed
              .filter((o) => rejected.includes(o.name))
              .map(({ index }) => ({ index, error: "bad" })),
          },
        });
      }),
    );
  });

  it("sends the new ingredients in one batch and skips the known ones", async () => {
    renderPage();
    await select("Arroz", "Tomate", "Leche");
    await addSelected();

    const notice = await screen.findByText(/Agregamos 2 ingredientes/);
    expect(notice).toHaveTextContent("Ya estaba en tu lista: Arroz.");
    expect(batches).toHaveLength(1);
    expect(batches[0].map((op) => op.payload)).toEqual([
      expect.objectContaining({ op: "create", name: "Tomate", quantity: 1 }),
      expect.objectContaining({ op: "create", name: "Leche", quantity: 1 }),
    ]);
    expect(batches[0][0].payload.idempotency_key).toBe(
      batches[0][0].idempotency_key,
    );
  });

  it("names the ingredients the server did not store", async () => {
    rejected = ["Leche"];
    renderPage();
    await select("Tomate", "Leche");
    await addSelected();

    const notice = await screen.findByRole("alert");
    expect(notice).toHaveTextContent("Agregamos 1 ingrediente a tu lista.");
    expect(notice).toHaveTextContent("No pudimos guardar: Leche.");
  });

  it("queues offline without duplicating on a second attempt", async () => {
    renderPage();
    await select("Tomate");
    setOnline(false);
    await addSelected();
    await screen.findByText(/Sin conexión: 1 ingrediente se agregará/);

    await select("Tomate");
    await addSelected();
    await screen.findByText(/Ya estaba en tu lista: Tomate/);
    expect(await getPendingOps()).toHaveLength(1);
    expect(batches).toHaveLength(0);
  });

  it("does not persist the selection", async () => {
    renderPage();
    await select("Tomate");
    expect(localStorage.getItem("root.shoppingList.checked")).toBeNull();
  });
});
