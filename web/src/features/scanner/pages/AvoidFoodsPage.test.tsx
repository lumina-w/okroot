import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { http, HttpResponse } from "msw";

import { mapUserProfileToUser } from "@/features/auth/mappers/userMapper";
import { useAuthStore } from "@/features/auth/stores/auth";
import { subscriptionActions } from "@/features/payments/stores/subscription";
import AvoidFoodsPage from "@/features/scanner/pages/AvoidFoodsPage";
import { useScanHistory } from "@/features/scanner/hooks/useScanHistory";
import { API_BASE_URL } from "@/shared/api";
import { fakeProfile } from "@/test/mocks/handlers";
import { server } from "@/test/mocks/server";
import { appWrapper, goOffline, goOnline } from "@/test/offline";

const AVOID_URL = `${API_BASE_URL}/scanner/avoid/`;
const PRO_BLOCK = "Función exclusiva de Plan Pro";

const scan = (id: number, name: string, verdict: "no" | "caution") => ({
  id,
  product_name: name,
  brand: "",
  verdict,
  risk_level: "contains",
  analysis_text: "",
  triggered_conditions: ["celiac"],
  hidden_ingredients: [],
  created_at: "2026-05-20T10:00:00Z",
});

let rows: ReturnType<typeof scan>[];
let requests: Record<string, string>[];
let planIsPro: boolean;

function DeleteFirst() {
  const { remove } = useScanHistory();
  return <button onClick={() => void remove(1)}>borrar</button>;
}

function open({ isPro = true } = {}) {
  planIsPro = isPro;
  useAuthStore.getState().setSession({
    access: "access.tok",
    refresh: "refresh.tok",
    user: { ...mapUserProfileToUser(fakeProfile), isPro },
  });
  render(
    <MemoryRouter>
      <AvoidFoodsPage />
      <DeleteFirst />
    </MemoryRouter>,
    { wrapper: appWrapper() },
  );
}

beforeEach(() => {
  subscriptionActions.reset();
  requests = [];
  rows = [
    scan(1, "Galletas", "no"),
    scan(2, "Pan", "no"),
    scan(3, "Yogur", "caution"),
  ];
  server.use(
    http.get(`${API_BASE_URL}/payments/subscription/`, () =>
      HttpResponse.json({
        data: { plan: planIsPro ? "pro" : "free", is_pro: planIsPro },
      }),
    ),
    http.get(AVOID_URL, ({ request }) => {
      const params = Object.fromEntries(new URL(request.url).searchParams);
      requests.push(params);
      const found = rows.filter(
        (r) =>
          (!params.verdict || r.verdict === params.verdict) &&
          r.product_name
            .toLowerCase()
            .includes((params.search ?? "").toLowerCase()),
      );
      // Two per page.
      const start = (Number(params.page) - 1) * 2;
      return HttpResponse.json({
        count: found.length,
        next: found.length > start + 2 ? `${AVOID_URL}?page=2` : null,
        previous: null,
        results: found.slice(start, start + 2),
        counts: {
          all: rows.length,
          no: rows.filter((r) => r.verdict === "no").length,
          caution: rows.filter((r) => r.verdict === "caution").length,
        },
      });
    }),
    http.delete(`${API_BASE_URL}/scanner/history/1/`, () => {
      rows = rows.filter((r) => r.id !== 1);
      return new HttpResponse(null, { status: 204 });
    }),
  );
});

afterEach(goOnline);

const filterButton = (name: RegExp) => screen.getByRole("button", { name });

describe("AvoidFoodsPage", () => {
  it("shows the server's totals, filters and pages", async () => {
    open();
    await screen.findByText("Galletas");
    expect(screen.queryByText("Yogur")).toBeNull();
    expect(filterButton(/^Todos/)).toHaveTextContent("3");
    expect(filterButton(/^Evitar/)).toHaveTextContent("2");
    expect(filterButton(/^Precaución/)).toHaveTextContent("1");

    fireEvent.click(screen.getByRole("button", { name: "Cargar más" }));
    await screen.findByText("Yogur");
    expect(requests).toEqual([{ page: "1" }, { page: "2" }]);

    fireEvent.click(filterButton(/^Precaución/));
    await waitFor(() => expect(screen.queryByText("Galletas")).toBeNull());
    expect(screen.getByText("Yogur")).toBeInTheDocument();
    expect(requests.at(-1)).toEqual({ page: "1", verdict: "caution" });
    expect(filterButton(/^Todos/)).toHaveTextContent("3");
  });

  it("searches once the typing stops", async () => {
    open();
    await screen.findByText("Galletas");
    const input = screen.getByRole("searchbox");
    for (const value of ["y", "yo", "yog "])
      fireEvent.change(input, { target: { value } });
    await screen.findByText("Yogur");
    expect(requests).toEqual([{ page: "1" }, { page: "1", search: "yog" }]);

    fireEvent.change(input, { target: { value: "zzz" } });
    expect(
      await screen.findByText("Sin resultados para tu búsqueda"),
    ).toBeInTheDocument();
  });

  it("says so when there is nothing to avoid", async () => {
    rows = [];
    open();
    expect(
      await screen.findByText("Aún no tienes alimentos por evitar"),
    ).toBeInTheDocument();
  });

  it("offers Pro to a free account without asking the server", async () => {
    open({ isPro: false });
    expect(await screen.findByText(PRO_BLOCK)).toBeInTheDocument();
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
    expect(requests).toEqual([]);
  });

  it("offers Pro when the server says the plan is over", async () => {
    let calls = 0;
    server.use(
      http.get(AVOID_URL, () => {
        calls += 1;
        return HttpResponse.json(
          { error: "Plan Pro", detail: "Solo Pro", code: "pro_required" },
          { status: 403 },
        );
      }),
    );
    open();
    expect(await screen.findByText(PRO_BLOCK)).toBeInTheDocument();
    expect(screen.queryByRole("searchbox")).toBeNull();
    expect(calls).toBe(1);
  });

  it("explains the missing list offline", async () => {
    goOffline();
    open();
    expect(await screen.findByText(/Necesitas internet/)).toBeInTheDocument();
    expect(screen.queryByText(/Aún no tienes/)).toBeNull();
    expect(screen.queryByText(PRO_BLOCK)).toBeNull();
  });

  it("drops a scan deleted from the history", async () => {
    open();
    await screen.findByText("Galletas");
    fireEvent.click(screen.getByRole("button", { name: "borrar" }));
    await waitFor(() => expect(screen.queryByText("Galletas")).toBeNull());
    expect(filterButton(/^Todos/)).toHaveTextContent("2");
  });
});
