import { beforeEach, describe, expect, it } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { http, HttpResponse } from "msw";

import RecetasPage from "@/features/recipes/pages/RecetasPage";
import { API_BASE_URL } from "@/shared/api";
import { server } from "@/test/mocks/server";

function renderPage() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={["/recipes"]}>
        <Routes>
          <Route path="/recipes" element={<RecetasPage />} />
          <Route path="/recipes/5" element={<p>detalle 5</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return client;
}

const block = () => screen.queryByRole("region", { name: "Para ti" });

describe("RecetasPage recommendations", () => {
  beforeEach(() => localStorage.clear());

  it("shows the recommended recipe with its macros and opens it", async () => {
    renderPage();
    expect(
      await screen.findByText("25 min · 420 kcal · 25 g prot"),
    ).toBeInTheDocument();
    await userEvent.click(
      screen.getByRole("button", {
        name: "Ver receta recomendada Bowl de quinoa",
      }),
    );
    expect(await screen.findByText("detalle 5")).toBeInTheDocument();
  });

  it("hides the block while searching or filtering", async () => {
    renderPage();
    await waitFor(() => expect(block()).toBeInTheDocument());
    const search = screen.getByRole("searchbox");
    await userEvent.type(search, "avena");
    expect(block()).not.toBeInTheDocument();
    await userEvent.clear(search);
    expect(block()).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "IG bajo" }));
    expect(block()).not.toBeInTheDocument();
  });

  it.each([
    ["empty", 200],
    ["failed", 500],
  ])("hides the block when the response is %s", async (_label, status) => {
    server.use(
      http.get(`${API_BASE_URL}/recipes/recommend/`, () =>
        HttpResponse.json({ data: [], message: "x" }, { status }),
      ),
    );
    const client = renderPage();
    await screen.findByText("Avena nocturna con cacao");
    await waitFor(() =>
      expect(client.getQueryState(["recipes", "recommend"])?.status).toBe(
        status === 200 ? "success" : "error",
      ),
    );
    expect(block()).not.toBeInTheDocument();
  });
});
