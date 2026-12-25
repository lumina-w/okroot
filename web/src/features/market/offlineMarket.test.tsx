import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClientProvider, type QueryClient } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { http, HttpResponse } from "msw";

import { mapUserProfileToUser } from "@/features/auth/mappers/userMapper";
import { useAuthStore } from "@/features/auth/stores/auth";
import MercadoPage from "@/features/market/pages/MercadoPage";
import type { MarketItemBackend } from "@/features/market/types/market";
import { API_BASE_URL } from "@/shared/api";
import { getPendingOps } from "@/shared/db/db";
import { createQueryClient } from "@/shared/sync/queryClient";
import { syncManager } from "@/shared/sync/SyncManager";
import { useSyncReconciliation } from "@/shared/sync/useSyncReconciliation";
import { fakeProfile } from "@/test/mocks/handlers";
import { server } from "@/test/mocks/server";

interface SentOp {
  type: string;
  payload: Record<string, unknown>;
}

const item = (id: number, name: string): MarketItemBackend => ({
  id,
  name,
  source: "base",
  is_purchased: false,
});

let network: boolean;
let rejectOps: boolean;
let items: MarketItemBackend[];
let calls: string[];
let sent: SentOp[];
let client: QueryClient;

const marketBody = () => ({
  data: { id: 1, week_start: "2026-06-01", generated_at: "", items },
});

function goOffline({ browserKnows = true } = {}) {
  network = false;
  if (browserKnows) window.dispatchEvent(new Event("offline"));
}

function goOnline() {
  network = true;
  window.dispatchEvent(new Event("online"));
}

function Reconciler() {
  useSyncReconciliation();
  return null;
}

/** A new QueryClient is what a page reload leaves: only IndexedDB survives. */
function open() {
  cleanup();
  client?.clear();
  client = createQueryClient();
  client.setDefaultOptions({
    queries: { ...client.getDefaultOptions().queries, retry: false },
  });
  render(
    <QueryClientProvider client={client}>
      <Reconciler />
      <MemoryRouter>
        <MercadoPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const checks = () =>
  screen.getAllByRole("button", { name: /^Marcar como/ }).map((b) =>
    b.getAttribute("aria-label") === "Marcar como no comprado",
  );
const tapCheck = (index: number) =>
  userEvent.click(
    screen.getAllByRole("button", { name: /^Marcar como/ })[index],
  );
async function deleteItem(name: string) {
  await userEvent.click(
    screen.getByRole("button", { name: `Eliminar ${name}` }),
  );
  const sheet = await screen.findByRole("dialog");
  await userEvent.click(
    within(sheet).getByRole("button", { name: "Eliminar" }),
  );
}
const queued = async () =>
  (await getPendingOps("pending")).map((op) => op.payload);
const expectQueued = (payloads: Record<string, unknown>[]) =>
  waitFor(async () => expect(await queued()).toEqual(payloads));

beforeEach(() => {
  network = true;
  rejectOps = false;
  items = [item(1, "Pollo"), item(2, "Arroz")];
  calls = [];
  sent = [];
  useAuthStore.getState().setSession({
    access: "access.tok",
    refresh: "refresh.tok",
    user: mapUserProfileToUser(fakeProfile),
  });
  server.use(
    http.all(`${API_BASE_URL}/*`, () =>
      network ? undefined : HttpResponse.error(),
    ),
    http.get(`${API_BASE_URL}/market/`, () => HttpResponse.json(marketBody())),
    http.post(`${API_BASE_URL}/market/regenerate/`, () => {
      calls.push("regenerate");
      items = [item(7, "Salmón")];
      return HttpResponse.json(marketBody());
    }),
    http.patch(`${API_BASE_URL}/market/items/:id/`, () => {
      calls.push("patch");
      return HttpResponse.json({ error: "No" }, { status: 400 });
    }),
    http.post(`${API_BASE_URL}/sync/batch/`, async ({ request }) => {
      const { operations } = (await request.json()) as {
        operations: SentOp[];
      };
      calls.push("sync");
      sent.push(...operations);
      if (rejectOps) {
        return HttpResponse.json({
          data: {
            synced: [],
            failed: operations.map((_, index) => ({ index, error: "No" })),
          },
        });
      }
      for (const { payload } of operations) {
        items =
          payload.op === "delete"
            ? items.filter((i) => i.id !== payload.backend_id)
            : items.map((i) =>
                i.id === payload.backend_id
                  ? { ...i, is_purchased: Boolean(payload.is_purchased) }
                  : i,
              );
      }
      return HttpResponse.json({
        data: {
          synced: operations.map((_, index) => ({ index, result: { id: 1 } })),
          failed: [],
        },
      });
    }),
  );
});

afterEach(async () => {
  // Before going online again, or the screen refetches into the next test.
  cleanup();
  client.clear();
  // A run still going would schedule its retry after the cancel.
  await waitFor(() => expect(syncManager.isBusy()).toBe(false));
  syncManager.cancelScheduledRetries();
  goOnline();
});

describe("market without a connection", () => {
  it("marks and deletes offline, survives a reload and syncs", async () => {
    open();
    await screen.findByText("Pollo");
    goOffline();
    await tapCheck(0);
    await waitFor(() => expect(checks()).toEqual([true, false]));
    await expectQueued([{ op: "update", backend_id: 1, is_purchased: true }]);
    await deleteItem("Arroz");
    await waitFor(() =>
      expect(screen.queryByText("Arroz")).not.toBeInTheDocument(),
    );
    await waitFor(async () => expect(await queued()).toHaveLength(2));

    open();
    await screen.findByText("Pollo");
    expect(checks()).toEqual([true]);
    expect(screen.queryByText("Arroz")).not.toBeInTheDocument();

    goOnline();
    await syncManager.syncAfterCurrent();
    expect(sent).toMatchObject([
      { type: "market", payload: { op: "update", backend_id: 1 } },
      { type: "market", payload: { op: "delete", backend_id: 2 } },
    ]);
    expect(items).toMatchObject([{ id: 1, is_purchased: true }]);
    await waitFor(() => expect(checks()).toEqual([true]));
  });

  it("queues only the last state of an item", async () => {
    open();
    await screen.findByText("Pollo");
    goOffline();
    await tapCheck(0);
    await expectQueued([{ op: "update", backend_id: 1, is_purchased: true }]);
    await tapCheck(0);
    await expectQueued([{ op: "update", backend_id: 1, is_purchased: false }]);
    await deleteItem("Pollo");
    await expectQueued([{ op: "delete", backend_id: 1 }]);
  });

  it("queues the change when the network fails mid-request", async () => {
    open();
    await screen.findByText("Pollo");
    goOffline({ browserKnows: false });
    await tapCheck(0);
    await waitFor(async () => expect(await queued()).toHaveLength(1));
    expect(checks()).toEqual([true, false]);
  });

  it("puts everything back and says so when the server rejects it", async () => {
    open();
    await screen.findByText("Pollo");
    goOffline();
    await deleteItem("Pollo");
    await waitFor(async () => expect(await queued()).toHaveLength(1));
    expect(screen.queryByText("Pollo")).not.toBeInTheDocument();

    rejectOps = true;
    goOnline();
    for (let i = 0; i < 3; i++) await syncManager.syncAfterCurrent();
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "No pudimos guardar un cambio en tu mercado.",
    );
    expect(await screen.findByText("Pollo")).toBeInTheDocument();
  });

  it("puts a change back when a direct request is refused", async () => {
    open();
    await screen.findByText("Pollo");
    await tapCheck(0);
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(calls).toContain("patch");
    await waitFor(() => expect(checks()).toEqual([false, false]));
    expect(await queued()).toEqual([]);
  });

  it("disables adding and regenerating offline, and explains why", async () => {
    open();
    await screen.findByText("Pollo");
    const regenerate = () => screen.getByRole("button", { name: "Regenerar" });
    const input = () => screen.getByPlaceholderText("Nombre del producto");
    expect(regenerate()).toBeEnabled();
    goOffline();
    expect(
      await screen.findByText(/Para agregar o regenerar el mercado/),
    ).toBeVisible();
    expect(regenerate()).toBeDisabled();
    expect(input()).toBeDisabled();
    goOnline();
    await waitFor(() => expect(regenerate()).toBeEnabled());
    expect(input()).toBeEnabled();
  });

  it("asks for a connection when no market is saved", async () => {
    goOffline();
    open();
    expect(
      await screen.findByText(/Necesitas conexión para ver tu mercado/),
    ).toBeVisible();
    expect(
      screen.queryByText("No tienes mercado esta semana."),
    ).not.toBeInTheDocument();
  });

  it("sends the queued changes before regenerating", async () => {
    open();
    await screen.findByText("Pollo");
    goOffline({ browserKnows: false });
    await tapCheck(0);
    await waitFor(async () => expect(await queued()).toHaveLength(1));
    network = true;
    await userEvent.click(screen.getByRole("button", { name: "Regenerar" }));
    expect(await screen.findByText("Salmón")).toBeInTheDocument();
    expect(calls.indexOf("sync")).toBeGreaterThan(-1);
    expect(calls.indexOf("sync")).toBeLessThan(calls.indexOf("regenerate"));
    expect(await queued()).toEqual([]);
  });

  it("keeps the typed name when adding fails", async () => {
    server.use(
      http.post(`${API_BASE_URL}/market/items/`, () => HttpResponse.error()),
    );
    open();
    await screen.findByText("Pollo");
    const input = screen.getByPlaceholderText("Nombre del producto");
    await userEvent.type(input, "Lentejas");
    await userEvent.click(
      screen.getByRole("button", { name: "Agregar al mercado" }),
    );
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(input).toHaveValue("Lentejas");
  });
});
