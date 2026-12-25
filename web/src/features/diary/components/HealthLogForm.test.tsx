import { beforeEach, describe, expect, it } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClientProvider, type QueryClient } from "@tanstack/react-query";
import { delay, http, HttpResponse } from "msw";

import { HealthLogForm } from "@/features/diary/components/HealthLogForm";
import { API_BASE_URL } from "@/shared/api";
import { getPendingOps } from "@/shared/db/db";
import { createQueryClient } from "@/shared/sync/queryClient";
import { server } from "@/test/mocks/server";
import { goOffline, goOnline, signIn } from "@/test/offline";

const HEALTH_URL = `${API_BASE_URL}/diary/health/`;
const DAY_1 = "2026-05-19";
const DAY_2 = "2026-05-18";

type Row = Record<string, unknown>;

const row = (date: string, extra: Row = {}): Row => ({
  id: 1,
  date,
  skin_status: null,
  glucose_mg_dl: null,
  energy_level: null,
  notes: "",
  created_at: "2026-05-19T00:00:00Z",
  updated_at: "2026-05-19T00:00:00Z",
  ...extra,
});

const FULL = {
  skin_status: "mild",
  glucose_mg_dl: "95.0",
  energy_level: 4,
  notes: "Dolor de cabeza",
};

let store: Record<string, Row>;
let posted: Row[];

function form(client: QueryClient, date: string) {
  return (
    <QueryClientProvider client={client}>
      <HealthLogForm date={date} />
    </QueryClientProvider>
  );
}

function renderForm(date = DAY_1) {
  const client = createQueryClient();
  client.setDefaultOptions({
    ...client.getDefaultOptions(),
    queries: { ...client.getDefaultOptions().queries, retry: false },
  });
  const view = render(form(client, date));
  return { showDate: (next: string) => view.rerender(form(client, next)) };
}

const glucose = () => screen.findByLabelText<HTMLInputElement>(/Glucosa/);
const notes = () => screen.getByLabelText<HTMLInputElement>("Notas");
const saveButton = () => screen.getByRole("button", { name: /Guardar/ });

describe("HealthLogForm", () => {
  beforeEach(() => {
    store = { [DAY_1]: row(DAY_1, FULL), [DAY_2]: row(DAY_2) };
    posted = [];
    server.use(
      http.get(HEALTH_URL, ({ request }) => {
        const date = new URL(request.url).searchParams.get("date") ?? "";
        return HttpResponse.json({ data: store[date] });
      }),
      http.post(HEALTH_URL, async ({ request }) => {
        const body = (await request.json()) as Row;
        posted.push(body);
        const date = String(body.date);
        store[date] = { ...store[date], ...body };
        return HttpResponse.json({ data: store[date] });
      }),
    );
  });

  it("loads the stored values of the day", async () => {
    renderForm();
    expect((await glucose()).value).toBe("95");
    expect(notes().value).toBe("Dolor de cabeza");
    expect(screen.getByRole("radio", { name: "4" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "Leve" })).toBeChecked();
    expect(saveButton()).toBeDisabled();
  });

  it("sends null, or an empty note, to clear each value", async () => {
    renderForm();
    fireEvent.change(await glucose(), { target: { value: "" } });
    fireEvent.change(notes(), { target: { value: "" } });
    fireEvent.click(screen.getByRole("radio", { name: "4" }));
    fireEvent.click(screen.getByRole("radio", { name: "Leve" }));
    fireEvent.click(saveButton());

    await waitFor(() => expect(posted).toHaveLength(1));
    expect(posted[0]).toEqual({
      date: DAY_1,
      skin_status: null,
      glucose_mg_dl: null,
      energy_level: null,
      notes: "",
    });
  });

  it("sends only the fields that changed", async () => {
    renderForm();
    fireEvent.change(await glucose(), { target: { value: "110.5" } });
    fireEvent.click(saveButton());

    await waitFor(() =>
      expect(posted).toEqual([{ date: DAY_1, glucose_mg_dl: 110.5 }]),
    );
    await screen.findByText("Guardado ✓");
  });

  it("rejects a glucose value the backend would refuse", async () => {
    renderForm();
    fireEvent.change(await glucose(), { target: { value: "95.25" } });
    expect(screen.getByRole("alert")).toHaveTextContent("máximo un decimal");
    expect(saveButton()).toBeDisabled();
  });

  it("drops unsaved values and hides the form while another day loads", async () => {
    server.use(
      http.get(HEALTH_URL, async ({ request }) => {
        const date = new URL(request.url).searchParams.get("date") ?? "";
        if (date === DAY_2) await delay(50);
        return HttpResponse.json({ data: store[date] });
      }),
    );
    const { showDate } = renderForm();
    fireEvent.change(await glucose(), { target: { value: "180" } });

    showDate(DAY_2);
    expect(screen.queryByLabelText(/Glucosa/)).toBeNull();
    expect(screen.queryByRole("button", { name: /Guardar/ })).toBeNull();

    expect((await glucose()).value).toBe("");
    fireEvent.click(screen.getByRole("radio", { name: "2" }));
    fireEvent.click(saveButton());
    await waitFor(() =>
      expect(posted).toEqual([{ date: DAY_2, energy_level: 2 }]),
    );
  });

  it("keeps a save on its own day when the date changes meanwhile", async () => {
    server.use(
      http.post(HEALTH_URL, async ({ request }) => {
        const body = (await request.json()) as Row;
        await delay(50);
        posted.push(body);
        store[DAY_1] = { ...store[DAY_1], ...body };
        return HttpResponse.json({ data: store[DAY_1] });
      }),
    );
    const { showDate } = renderForm();
    fireEvent.change(await glucose(), { target: { value: "180" } });
    fireEvent.click(saveButton());
    showDate(DAY_2);

    await waitFor(() =>
      expect(posted).toEqual([{ date: DAY_1, glucose_mg_dl: 180 }]),
    );
    expect((await glucose()).value).toBe("");

    showDate(DAY_1);
    expect((await glucose()).value).toBe("180");
  });

  it("offers a retry instead of a blank form when the day fails to load", async () => {
    server.use(
      http.get(
        HEALTH_URL,
        () => HttpResponse.json({ detail: "boom" }, { status: 500 }),
        { once: true },
      ),
    );
    renderForm();
    const retry = await screen.findByRole("button", { name: "Reintentar" });
    expect(screen.queryByRole("button", { name: /Guardar/ })).toBeNull();

    fireEvent.click(retry);
    expect((await glucose()).value).toBe("95");
  });

  it("counts only the days that have a record", async () => {
    server.use(
      http.get(`${API_BASE_URL}/diary/health/week/`, () =>
        HttpResponse.json({
          data: {
            days: [row(DAY_1, FULL), row(DAY_2, { id: null })],
            avg_glucose: 95,
          },
        }),
      ),
    );
    renderForm();
    expect(
      await screen.findByText("1 día con registro de salud esta semana"),
    ).toBeInTheDocument();
  });

  it("cannot be saved offline for a day it does not know", async () => {
    signIn();
    goOffline();
    try {
      renderForm();
      expect(await screen.findByRole("alert")).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /Guardar/ })).toBeNull();
      expect(screen.queryByLabelText("Notas")).toBeNull();
    } finally {
      goOnline();
    }
  });

  it("saves offline, keeping what was not changed", async () => {
    signIn();
    renderForm();
    await glucose();
    goOffline();
    try {
      fireEvent.change(notes(), { target: { value: "Mejor" } });
      fireEvent.click(saveButton());
      await waitFor(async () =>
        expect((await getPendingOps("pending")).map((o) => o.payload)).toEqual([
          { date: DAY_1, notes: "Mejor" },
        ]),
      );
      expect((await glucose()).value).toBe("95");
      expect(notes().value).toBe("Mejor");
    } finally {
      goOnline();
    }
  });
});
