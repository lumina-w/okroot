import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { http, HttpResponse } from "msw";

import type { PendingOp } from "@/shared/types/sync";

const mem = vi.hoisted(() => ({ rows: [] as PendingOp[], online: true }));

vi.mock("@/shared/connectivity/connectivity", () => ({
  connectivityManager: {
    isOnline: () => mem.online,
    subscribe: () => () => {},
  },
}));

// happy-dom has no IndexedDB, so the queue lives in memory here.
vi.mock("@/shared/db/db", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/shared/db/db")>()),
  savePendingOps: async (ops: PendingOp[]) => {
    for (const op of ops)
      mem.rows.push({
        ...op,
        id: mem.rows.length + 1,
        status: "pending",
        retryCount: 0,
        createdAt: new Date(),
      });
  },
  getPendingOps: async (status: string) =>
    mem.rows.filter((r) => r.status === status),
  getPendingOpsByKeys: async (keys: string[]) =>
    mem.rows.filter((r) => keys.includes(r.idempotencyKey)),
  countPendingOps: async () => 0,
  updatePendingOp: async (id: number, patch: Partial<PendingOp>) => {
    mem.rows = mem.rows.map((r) => (r.id === id ? { ...r, ...patch } : r));
  },
  clearOldSyncedOps: async () => 0,
}));

import ShoppingListPage from "@/features/shopping/pages/ShoppingListPage";
import { API_BASE_URL } from "@/shared/api";
import { syncManager } from "@/shared/sync/SyncManager";
import { server } from "@/test/mocks/server";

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

describe("ShoppingListPage", () => {
  beforeEach(() => {
    mem.rows = [];
    mem.online = true;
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
    mem.online = false;
    await addSelected();
    await screen.findByText(/Sin conexión: 1 ingrediente se agregará/);

    await select("Tomate");
    await addSelected();
    await screen.findByText(/Ya estaba en tu lista: Tomate/);
    expect(mem.rows).toHaveLength(1);
    expect(batches).toHaveLength(0);
  });

  it("does not persist the selection", async () => {
    renderPage();
    await select("Tomate");
    expect(localStorage.getItem("root.shoppingList.checked")).toBeNull();
  });
});
