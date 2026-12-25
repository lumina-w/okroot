import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClientProvider, type QueryClient } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { http, HttpResponse } from "msw";

import { mapUserProfileToUser } from "@/features/auth/mappers/userMapper";
import { useAuthStore } from "@/features/auth/stores/auth";
import RecetaDetailPage from "@/features/recipes/pages/RecetaDetailPage";
import RecetasPage from "@/features/recipes/pages/RecetasPage";
import type { RecipeBackend } from "@/features/recipes/types/recipes";
import { API_BASE_URL } from "@/shared/api";
import { getPendingOps } from "@/shared/db/db";
import { createQueryClient } from "@/shared/sync/queryClient";
import { syncManager } from "@/shared/sync/SyncManager";
import { useSyncReconciliation } from "@/shared/sync/useSyncReconciliation";
import { fakeProfile } from "@/test/mocks/handlers";
import { server } from "@/test/mocks/server";

const RECIPE = {
  id: 1,
  name: "Avena nocturna",
  description: "",
  meal_type: "breakfast",
  prep_time_min: 10,
  difficulty: "easy",
  calories: 350,
  protein_g: "14.0",
  carbs_g: "50.0",
  fat_g: "9.0",
  fiber_g: "8.0",
  is_sin_tacc: true,
  is_sin_lactosa: true,
  is_sin_azucar: true,
  is_bajo_ig: true,
  ingredients: ["80g avena"],
  steps: ["Mezclar"],
  image_url: null,
  requires_specialty_ingredients: false,
  is_favorited: false,
} satisfies RecipeBackend;

interface SentOp {
  type: string;
  idempotency_key: string;
  payload: Record<string, unknown>;
}

let network: boolean;
let rejectOps: boolean;
let recipes: RecipeBackend[];
let direct: string[];
let sent: SentOp[];
let client: QueryClient;

const favorited = (id: number, value: boolean) => {
  recipes = recipes.map((r) =>
    r.id === id ? { ...r, is_favorited: value } : r,
  );
};

/** `browserKnows: false` is a network that fails while the browser is online. */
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
function open(path = "/recipes") {
  cleanup();
  client?.clear();
  client = createQueryClient();
  client.setDefaultOptions({
    queries: { ...client.getDefaultOptions().queries, retry: false },
  });
  render(
    <QueryClientProvider client={client}>
      <Reconciler />
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/recipes" element={<RecetasPage />} />
          <Route path="/recipes/:id" element={<RecetaDetailPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const heart = () => screen.findByRole("button", { name: /favoritos$/ });
const expectHeart = (pressed: boolean) =>
  waitFor(async () =>
    expect(await heart()).toHaveAttribute("aria-pressed", String(pressed)),
  );
const tapHeart = async () => userEvent.click(await heart());
const queuedOps = async () =>
  (await getPendingOps("pending")).map((op) => op.payload);

beforeEach(() => {
  network = true;
  rejectOps = false;
  recipes = [RECIPE];
  direct = [];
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
    http.get(`${API_BASE_URL}/recipes/`, ({ request }) => {
      const onlyFavorites = new URL(request.url).searchParams.has("favorites");
      const results = recipes.filter((r) => !onlyFavorites || r.is_favorited);
      return HttpResponse.json({
        count: results.length,
        next: null,
        previous: null,
        results,
      });
    }),
    http.get(`${API_BASE_URL}/recipes/1/`, () =>
      HttpResponse.json({ data: recipes[0] }),
    ),
    http.post(`${API_BASE_URL}/recipes/1/favorite/`, () => {
      direct.push("add");
      favorited(1, true);
      return HttpResponse.json({ data: { id: 9, recipe: 1 } });
    }),
    http.delete(`${API_BASE_URL}/recipes/1/favorite/`, () => {
      direct.push("remove");
      favorited(1, false);
      return new HttpResponse(null, { status: 204 });
    }),
    http.post(`${API_BASE_URL}/sync/batch/`, async ({ request }) => {
      const { operations } = (await request.json()) as {
        operations: SentOp[];
      };
      sent.push(...operations);
      if (rejectOps) {
        return HttpResponse.json({
          data: {
            synced: [],
            failed: operations.map((_, index) => ({ index, error: "No" })),
          },
        });
      }
      for (const { payload } of operations)
        favorited(Number(payload.recipe_id), payload.op === "add");
      return HttpResponse.json({
        data: {
          synced: operations.map((_, index) => ({ index, result: { id: 9 } })),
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
  network = true;
  window.dispatchEvent(new Event("online"));
});

describe.each([
  ["list", "/recipes"],
  ["detail", "/recipes/1"],
])("favorites without a connection (%s)", (_name, path) => {
  it("queues the change, shows it at once and keeps it after a reload", async () => {
    open(path);
    await expectHeart(false);
    goOffline();
    await tapHeart();
    await expectHeart(true);
    await waitFor(async () =>
      expect(await queuedOps()).toEqual([{ op: "add", recipe_id: 1 }]),
    );
    expect(direct).toEqual([]);

    open(path);
    await expectHeart(true);

    goOnline();
    await syncManager.syncAfterCurrent();
    expect(sent).toMatchObject([
      { type: "favorite", payload: { op: "add", recipe_id: 1 } },
    ]);
    expect(recipes[0].is_favorited).toBe(true);
    await expectHeart(true);
    expect(await queuedOps()).toEqual([]);
  });

  it("queues the change when the network fails mid-request", async () => {
    open(path);
    await expectHeart(false);
    goOffline({ browserKnows: false });
    await tapHeart();
    await expectHeart(true);
    await waitFor(async () => expect(await queuedOps()).toHaveLength(1));
  });
});

describe("favorites", () => {
  it.each([
    ["not saved", false],
    ["saved", true],
  ])(
    "ends as it started after two offline taps (%s)",
    async (_name, initial) => {
      favorited(1, initial);
      open();
      await expectHeart(initial);
      goOffline();
      await tapHeart();
      await expectHeart(!initial);
      await waitFor(async () => expect(await queuedOps()).toHaveLength(1));
      await waitFor(async () => expect(await heart()).toBeEnabled());
      await tapHeart();
      await expectHeart(initial);
      await waitFor(async () =>
        expect(await queuedOps()).toEqual([
          { op: initial ? "add" : "remove", recipe_id: 1 },
        ]),
      );

      goOnline();
      await syncManager.syncAfterCurrent();
      expect(recipes[0].is_favorited).toBe(initial);
      await expectHeart(initial);
    },
  );

  it("does not let an older queued change undo a newer one", async () => {
    open();
    await expectHeart(false);
    goOffline({ browserKnows: false });
    await tapHeart();
    await waitFor(async () => expect(await queuedOps()).toHaveLength(1));
    await waitFor(async () => expect(await heart()).toBeEnabled());

    // Keep the first change in the queue until the second tap.
    await waitFor(() => expect(syncManager.isBusy()).toBe(false));
    syncManager.cancelScheduledRetries();
    network = true;
    await tapHeart();
    await waitFor(() => expect(sent.at(-1)?.payload.op).toBe("remove"));
    await syncManager.syncAfterCurrent();
    expect(direct).toEqual([]);
    expect(recipes[0].is_favorited).toBe(false);
    await expectHeart(false);
  });

  it("goes back and says so when the server rejects the queued change", async () => {
    open();
    await expectHeart(false);
    goOffline();
    await tapHeart();
    await waitFor(async () => expect(await queuedOps()).toHaveLength(1));

    rejectOps = true;
    goOnline();
    for (let i = 0; i < 3; i++) await syncManager.syncAfterCurrent();
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "No pudimos guardar un cambio en tus favoritas.",
    );
    await expectHeart(false);
  });

  it("goes back when a direct change is refused", async () => {
    server.use(
      http.post(`${API_BASE_URL}/recipes/1/favorite/`, () =>
        HttpResponse.json({ error: "No" }, { status: 400 }),
      ),
    );
    open();
    await expectHeart(false);
    await tapHeart();
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    await expectHeart(false);
    expect(await queuedOps()).toEqual([]);
  });

  it("filters the saved recipes offline, with the queued favorites", async () => {
    recipes = [RECIPE, { ...RECIPE, id: 2, name: "Sopa" }];
    open();
    await screen.findByText("Sopa");
    goOffline();
    await userEvent.click(
      screen.getByRole("button", { name: "Guardar Sopa en favoritos" }),
    );
    await waitFor(async () => expect(await queuedOps()).toHaveLength(1));
    open();
    expect(await screen.findByText(/Ves las recetas guardadas/)).toBeVisible();
    await userEvent.click(screen.getByRole("button", { name: "Favoritas" }));
    await waitFor(() =>
      expect(screen.queryByText("Avena nocturna")).not.toBeInTheDocument(),
    );
    expect(screen.getByText("Sopa")).toBeInTheDocument();
  });

  it("never offers a saved recipe that is no longer safe for the user", async () => {
    recipes = [RECIPE, { ...RECIPE, id: 2, name: "Pan", is_sin_tacc: false }];
    const user = mapUserProfileToUser(fakeProfile);
    useAuthStore.setState({ user: { ...user, isCeliaca: false } });
    open();
    await screen.findByText("Pan");
    useAuthStore.setState({ user: { ...user, isCeliaca: true } });
    goOffline();
    open();
    await screen.findByText("Avena nocturna");
    expect(screen.queryByText("Pan")).not.toBeInTheDocument();
  });

  it("shows the connection error when nothing is saved", async () => {
    goOffline();
    open();
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "No se pudo conectar",
    );
    expect(screen.queryByText(/con ese filtro/)).not.toBeInTheDocument();
  });
});
