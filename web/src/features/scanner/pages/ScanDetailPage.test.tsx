import { describe, expect, it, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import { http, HttpResponse } from "msw";

import ScanDetailPage from "@/features/scanner/pages/ScanDetailPage";
import { initAuthBridge, API_BASE_URL } from "@/shared/api";
import { useAuthStore } from "@/features/auth/stores/auth";
import { mapUserProfileToUser } from "@/features/auth/mappers/userMapper";
import { server } from "@/test/mocks/server";
import { fakeProfile } from "@/test/mocks/handlers";

initAuthBridge();

function renderAt(url: string) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[url]}>
        <Routes>
          <Route path="/scanner/history/:id" element={<ScanDetailPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("ScanDetailPage", () => {
  beforeEach(() => {
    localStorage.clear();
    useAuthStore.getState().clearAuth();
    useAuthStore.getState().setSession({
      access: "access.tok",
      refresh: "refresh.tok",
      user: mapUserProfileToUser(fakeProfile),
    });
  });

  it("renders the mapped scan details", async () => {
    server.use(
      http.get(`${API_BASE_URL}/scanner/history/:id/`, () =>
        HttpResponse.json({
          data: {
            id: 7,
            product_name: "Galletas de arroz",
            brand: "Marca X",
            verdict: "ok",
            risk_level: "safe",
            analysis_text: "Sin TACC.",
            triggered_conditions: ["celiac"],
            created_at: "2026-05-24T14:03:11Z",
          },
        }),
      ),
    );

    renderAt("/scanner/history/7");

    await waitFor(() =>
      expect(screen.getByText("Galletas de arroz")).toBeInTheDocument(),
    );
    expect(screen.getByText("Marca X")).toBeInTheDocument();
    expect(screen.getByText("Celiaquía")).toBeInTheDocument();
    expect(screen.getByText("Seguro")).toBeInTheDocument();
    expect(
      screen.getByText("Vista previa de etiqueta (mockup)"),
    ).toBeInTheDocument();
  });

  it("renders the real scan photo when thumbnail_url is present", async () => {
    server.use(
      http.get(`${API_BASE_URL}/scanner/history/:id/`, () =>
        HttpResponse.json({
          data: {
            id: 8,
            product_name: "Yogur natural",
            verdict: "ok",
            risk_level: "safe",
            triggered_conditions: [],
            thumbnail_url: "https://res.cloudinary.com/demo/image/upload/scan.jpg",
          },
        }),
      ),
    );

    renderAt("/scanner/history/8");

    const img = await screen.findByRole("img", {
      name: "Foto de Yogur natural",
    });
    expect(img).toHaveAttribute(
      "src",
      "https://res.cloudinary.com/demo/image/upload/scan.jpg",
    );
  });

  it("shows an error state when the scan can't be loaded", async () => {
    server.use(
      http.get(`${API_BASE_URL}/scanner/history/:id/`, () =>
        HttpResponse.json({ detail: "not found" }, { status: 404 }),
      ),
    );

    renderAt("/scanner/history/999");

    await waitFor(() =>
      expect(
        screen.getByText("No pudimos cargar este escaneo"),
      ).toBeInTheDocument(),
    );
  });
});
