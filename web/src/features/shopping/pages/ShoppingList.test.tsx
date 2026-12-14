import { describe, it, expect, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { http, HttpResponse } from "msw";

import ShoppingList from "@/features/shopping/pages/ShoppingList";
import { initAuthBridge, API_BASE_URL } from "@/shared/api";
import { useAuthStore } from "@/features/auth/stores/auth";
import { mapUserProfileToUser } from "@/features/auth/mappers/userMapper";
import { server } from "@/test/mocks/server";
import { fakeProfile } from "@/test/mocks/handlers";

initAuthBridge();

const ITEMS_URL = `${API_BASE_URL}/recipes/shopping-list/items/`;

function renderPage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <ShoppingList />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("ShoppingList", () => {
  beforeEach(() => {
    localStorage.clear();
    useAuthStore.getState().clearAuth();
    useAuthStore.getState().setSession({
      access: "access.tok",
      refresh: "refresh.tok",
      user: mapUserProfileToUser(fakeProfile),
    });
  });

  it("shows a visible error when the list fails to load, instead of an empty list", async () => {
    server.use(
      http.get(ITEMS_URL, () =>
        HttpResponse.json({ detail: "boom" }, { status: 500 }),
      ),
    );

    renderPage();

    await waitFor(() => expect(screen.getByRole("alert")).toBeInTheDocument());
    expect(
      screen.queryByText("Todavía no tienes items en tu lista."),
    ).not.toBeInTheDocument();
  });

  it("renders items from the server once loaded", async () => {
    server.use(
      http.get(ITEMS_URL, () =>
        HttpResponse.json({
          data: {
            items: [
              {
                id: 1,
                name: "Arroz",
                quantity: 2,
                unit: "kg",
                category: "granos",
                bought: false,
              },
            ],
          },
        }),
      ),
    );

    renderPage();

    await waitFor(() => expect(screen.getByText("Arroz")).toBeInTheDocument());
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});
