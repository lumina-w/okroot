import { describe, expect, it, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { http, HttpResponse } from "msw";

import ScanHistoryPage from "@/features/scanner/pages/ScanHistoryPage";
import { initAuthBridge, API_BASE_URL } from "@/shared/api";
import { useAuthStore } from "@/features/auth/stores/auth";
import { mapUserProfileToUser } from "@/features/auth/mappers/userMapper";
import { server } from "@/test/mocks/server";
import { fakeProfile } from "@/test/mocks/handlers";

initAuthBridge();

function renderPage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <ScanHistoryPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function mockPaginatedHistory() {
  server.use(
    http.get(`${API_BASE_URL}/scanner/history/`, ({ request }) => {
      const page = new URL(request.url).searchParams.get("page");
      if (page === "2") {
        return HttpResponse.json({
          count: 3,
          next: null,
          previous: `${API_BASE_URL}/scanner/history/?page=1`,
          results: [
            {
              id: 5,
              product_name: "Yogur natural",
              brand: "",
              verdict: "ok",
              risk_level: "safe",
              analysis_text: "Apto.",
              triggered_conditions: [],
              created_at: "2026-05-20T10:00:00Z",
            },
          ],
        });
      }
      return HttpResponse.json({
        count: 3,
        next: `${API_BASE_URL}/scanner/history/?page=2`,
        previous: null,
        results: [
          {
            id: 7,
            product_name: "Galletas de arroz",
            brand: "Marca X",
            verdict: "ok",
            risk_level: "safe",
            analysis_text: "Sin TACC.",
            triggered_conditions: [],
            created_at: "2026-05-24T14:03:11Z",
          },
          {
            id: 6,
            product_name: "Pan lactal",
            brand: "",
            verdict: "no",
            risk_level: "contains",
            analysis_text: "Contiene gluten.",
            triggered_conditions: ["celiac"],
            created_at: "2026-05-23T10:00:00Z",
          },
        ],
      });
    }),
  );
}

describe("ScanHistoryPage", () => {
  beforeEach(() => {
    localStorage.clear();
    useAuthStore.getState().clearAuth();
    useAuthStore.getState().setSession({
      access: "access.tok",
      refresh: "refresh.tok",
      user: mapUserProfileToUser(fakeProfile),
    });
  });

  it("does not show a 'load more' control when there is a single page", async () => {
    renderPage();

    await waitFor(() =>
      expect(screen.getByText("Galletas de arroz")).toBeInTheDocument(),
    );
    expect(screen.queryByText("Cargar más")).not.toBeInTheDocument();
  });

  it("loads the next page when 'Cargar más' is clicked", async () => {
    mockPaginatedHistory();
    renderPage();

    await waitFor(() =>
      expect(screen.getByText("Galletas de arroz")).toBeInTheDocument(),
    );
    expect(screen.getByText("Pan lactal")).toBeInTheDocument();

    const loadMoreBtn = screen.getByText("Cargar más");
    fireEvent.click(loadMoreBtn);

    await waitFor(() =>
      expect(screen.getByText("Yogur natural")).toBeInTheDocument(),
    );
    expect(screen.queryByText("Cargar más")).not.toBeInTheDocument();
  });

  it("asks for confirmation before deleting a scan and warns that it cannot be undone", async () => {
    let deleteCalled = false;
    server.use(
      http.delete(`${API_BASE_URL}/scanner/history/:id/`, () => {
        deleteCalled = true;
        return new HttpResponse(null, { status: 204 });
      }),
    );

    renderPage();

    const deleteBtn = await screen.findByRole("button", {
      name: "Eliminar escaneo de Galletas de arroz",
    });
    fireEvent.click(deleteBtn);

    expect(await screen.findByText("¿Eliminar escaneo?")).toBeInTheDocument();
    expect(
      screen.getByText(/Esta acción no se puede revertir/i),
    ).toBeInTheDocument();
    expect(deleteCalled).toBe(false);

    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    await waitFor(() =>
      expect(screen.queryByText("¿Eliminar escaneo?")).not.toBeInTheDocument(),
    );
    expect(deleteCalled).toBe(false);

    fireEvent.click(deleteBtn);
    fireEvent.click(await screen.findByRole("button", { name: "Eliminar" }));

    await waitFor(() => expect(deleteCalled).toBe(true));
  });
});
