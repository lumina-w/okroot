import { beforeEach, describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { http, HttpResponse } from "msw";

import ScannerPage from "@/features/scanner/pages/ScannerPage";
import { useAuthStore } from "@/features/auth/stores/auth";
import { mapUserProfileToUser } from "@/features/auth/mappers/userMapper";
import { API_BASE_URL, initAuthBridge } from "@/shared/api";
import { fakeProfile } from "@/test/mocks/handlers";
import { server } from "@/test/mocks/server";

initAuthBridge();

function scanWith429(body: Record<string, string>) {
  server.use(
    http.post(`${API_BASE_URL}/scanner/analyze/`, () =>
      HttpResponse.json(body, { status: 429 }),
    ),
  );
  render(
    <QueryClientProvider
      client={
        new QueryClient({
          defaultOptions: {
            queries: { retry: false },
            mutations: { retry: false },
          },
        })
      }
    >
      <MemoryRouter>
        <ScannerPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  fireEvent.change(screen.getByLabelText("Subir imagen de la etiqueta"), {
    target: {
      files: [new File([new Uint8Array(1024)], "x", { type: "image/jpeg" })],
    },
  });
}

describe("ScannerPage 429 handling", () => {
  beforeEach(() => {
    useAuthStore.getState().setSession({
      access: "access.tok",
      refresh: "refresh.tok",
      user: mapUserProfileToUser(fakeProfile),
    });
  });

  it("shows the monthly limit and the upgrade prompt for the quota", async () => {
    scanWith429({
      error: "Límite mensual alcanzado.",
      detail: "Agotaste tus 30 escaneos del mes.",
    });
    expect(
      await screen.findByText(/Alcanzaste el límite mensual/),
    ).toBeInTheDocument();
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
  });

  it("asks to retry later, without an upgrade, for the hourly throttle", async () => {
    scanWith429({ detail: "Request was throttled. Expected in 120 seconds." });
    expect(
      await screen.findByText(/Intenta de nuevo en un rato/),
    ).toBeInTheDocument();
    expect(screen.queryByText(/límite mensual/)).toBeNull();
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
