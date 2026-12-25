import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { http, HttpResponse } from "msw";

import { API_BASE_URL } from "@/shared/api";
import { db, getPendingOps, savePendingOp } from "@/shared/db/db";
import { useConfirmedLogout } from "@/shared/hooks/useConfirmedLogout";
import { syncManager } from "@/shared/sync/SyncManager";
import { server } from "@/test/mocks/server";
import { goOffline, goOnline, signIn } from "@/test/offline";

const TITLE = "¿Cerrar sesión y perder cambios?";
const logout = vi.fn(async () => {});

function Page() {
  const { requestLogout, isPreparing, confirmLogout } =
    useConfirmedLogout(logout);
  return (
    <>
      <button onClick={() => void requestLogout()} disabled={isPreparing}>
        Salir
      </button>
      {confirmLogout}
    </>
  );
}

function tapLogout() {
  render(<Page />);
  fireEvent.click(screen.getByRole("button", { name: "Salir" }));
}

const queueMeal = (key: string) =>
  savePendingOp({ idempotencyKey: key, type: "meal", payload: {} });

const answerSync = (data: unknown) =>
  server.use(
    http.post(`${API_BASE_URL}/sync/batch/`, () => HttpResponse.json({ data })),
  );

beforeEach(() => {
  logout.mockClear();
  signIn();
});

afterEach(() => {
  syncManager.cancelScheduledRetries();
  goOnline();
});

describe("useConfirmedLogout", () => {
  it("signs out at once when nothing would be lost", async () => {
    tapLogout();
    await waitFor(() => expect(logout).toHaveBeenCalledTimes(1));
    expect(screen.queryByText(TITLE)).toBeNull();
  });

  it("saves the queue first, and does not ask if that worked", async () => {
    await queueMeal("a");
    answerSync({ synced: [{ index: 0, result: { id: 1 } }], failed: [] });
    tapLogout();
    await waitFor(() => expect(logout).toHaveBeenCalledTimes(1));
    expect(await getPendingOps("synced")).toHaveLength(1);
    expect(screen.queryByText(TITLE)).toBeNull();
  });

  it("offline, says how many changes would be lost and waits", async () => {
    await queueMeal("a");
    await queueMeal("b");
    goOffline();
    tapLogout();
    expect(await screen.findByText(TITLE)).toBeInTheDocument();
    expect(screen.getByText(/Tienes 2 cambios/)).toBeInTheDocument();
    expect(logout).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    await waitFor(() => expect(screen.queryByText(TITLE)).toBeNull());
    expect(logout).not.toHaveBeenCalled();
    expect(await getPendingOps("pending")).toHaveLength(2);
  });

  it("counts the rejected changes too, and signs out once confirmed", async () => {
    const id = await queueMeal("a");
    await db.pending_ops.update(id, { status: "failed" });
    tapLogout();
    expect(await screen.findByText(/Tienes 1 cambio /)).toBeInTheDocument();
    const confirm = screen.getByRole("button", { name: "Cerrar sesión" });
    await waitFor(() => expect(confirm).toBeEnabled());
    fireEvent.click(confirm);
    await waitFor(() => expect(logout).toHaveBeenCalledTimes(1));
  });

  it("ignores the changes of another account", async () => {
    await queueMeal("a");
    signIn("someone-else");
    goOffline();
    tapLogout();
    await waitFor(() => expect(logout).toHaveBeenCalledTimes(1));
  });
});
