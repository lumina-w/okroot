import { beforeEach, describe, expect, it } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { http, HttpResponse } from "msw";

import { SyncStatusBadge } from "@/shared/components/SyncStatusBadge";
import { API_BASE_URL } from "@/shared/api";
import { db, getPendingOps, savePendingOp } from "@/shared/db/db";
import { server } from "@/test/mocks/server";
import { signIn } from "@/test/offline";

async function rejectedMeal() {
  const id = await savePendingOp({
    idempotencyKey: "k",
    type: "meal",
    payload: { op: "create", food_name: "Arroz" },
  });
  await db.pending_ops.update(id, { status: "failed", retryCount: 2 });
}

async function openSheet() {
  render(<SyncStatusBadge />);
  expect(
    await screen.findByText("Un cambio no se pudo guardar."),
  ).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: /fallidas/ }));
  await screen.findByText("Comida · agregar · Arroz");
}

describe("SyncStatusBadge with rejected changes", () => {
  beforeEach(async () => {
    signIn();
    await rejectedMeal();
  });

  it("lists them and sends them again on request", async () => {
    server.use(
      http.post(`${API_BASE_URL}/sync/batch/`, () =>
        HttpResponse.json({
          data: { synced: [{ index: 0, result: { id: 1 } }], failed: [] },
        }),
      ),
    );
    await openSheet();
    fireEvent.click(screen.getByRole("button", { name: "Reintentar" }));
    await waitFor(async () =>
      expect(await getPendingOps("synced")).toHaveLength(1),
    );
    await waitFor(() =>
      expect(screen.queryByText("Un cambio no se pudo guardar.")).toBeNull(),
    );
  });

  it("discards them", async () => {
    await openSheet();
    fireEvent.click(screen.getByRole("button", { name: "Descartar" }));
    await waitFor(async () => expect(await getPendingOps()).toEqual([]));
  });
});
