import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { http, HttpResponse } from "msw";

import RecetaDetailPage from "@/features/recipes/pages/RecetaDetailPage";
import { API_BASE_URL } from "@/shared/api";
import { savePendingOp } from "@/shared/db/db";
import { syncManager } from "@/shared/sync/SyncManager";
import { server } from "@/test/mocks/server";
import { appWrapper, signIn } from "@/test/offline";

const FAILED = /No pudimos guardar el cambio en tus favoritas/;

const rejectedFavorite = (recipeId: number) =>
  savePendingOp({
    idempotencyKey: `favorite-${recipeId}`,
    type: "favorite",
    payload: { op: "add", recipe_id: recipeId },
    // One rejection away from being given up.
    retryCount: 2,
  });

async function openRecipe() {
  render(
    <MemoryRouter initialEntries={["/recipes/1"]}>
      <Routes>
        <Route path="/recipes/:id" element={<RecetaDetailPage />} />
      </Routes>
    </MemoryRouter>,
    { wrapper: appWrapper() },
  );
  return screen.findByRole("button", { name: "Guardar en favoritos" });
}

beforeEach(() => {
  signIn();
  server.use(
    http.get(`${API_BASE_URL}/recipes/1/`, () =>
      HttpResponse.json({
        data: {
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
          ingredients: [],
          steps: [],
          image_url: null,
          is_favorited: false,
        },
      }),
    ),
    http.post(`${API_BASE_URL}/recipes/1/favorite/`, () =>
      HttpResponse.json({ error: "No" }, { status: 400 }),
    ),
    http.post(`${API_BASE_URL}/sync/batch/`, () =>
      HttpResponse.json({
        data: { synced: [], failed: [{ index: 0, error: "No" }] },
      }),
    ),
  );
});

afterEach(() => syncManager.cancelScheduledRetries());

describe("RecetaDetailPage favorites", () => {
  it("says when the change could not be saved, until dismissed", async () => {
    const heart = await openRecipe();
    expect(screen.queryByText(FAILED)).toBeNull();
    await userEvent.click(heart);
    expect(await screen.findByText(FAILED)).toBeInTheDocument();
    expect(heart).toHaveAttribute("aria-pressed", "false");

    await userEvent.click(screen.getByRole("button", { name: /cerrar/i }));
    await waitFor(() => expect(screen.queryByText(FAILED)).toBeNull());
    await userEvent.click(heart);
    expect(await screen.findByText(FAILED)).toBeInTheDocument();
  });

  it("reports a queued change of this recipe that the server refused", async () => {
    await openRecipe();
    await rejectedFavorite(1);
    await syncManager.syncAll();
    expect(await screen.findByText(FAILED)).toBeInTheDocument();
  });

  it("ignores the ones of other recipes", async () => {
    await openRecipe();
    await rejectedFavorite(2);
    await syncManager.syncAll();
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(screen.queryByText(FAILED)).toBeNull();
  });
});
