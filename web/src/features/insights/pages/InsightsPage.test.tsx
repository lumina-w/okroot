import { beforeEach, describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { http, HttpResponse } from "msw";

import InsightsPage from "@/features/insights/pages/InsightsPage";
import { API_BASE_URL, initAuthBridge } from "@/shared/api";
import { useAuthStore } from "@/features/auth/stores/auth";
import { mapUserProfileToUser } from "@/features/auth/mappers/userMapper";
import { fakeAccess, fakeProfile, fakeRefresh } from "@/test/mocks/handlers";
import { server } from "@/test/mocks/server";

initAuthBridge();

function renderPage(calories: number | null, daysOnTarget: number | null) {
  const profile = { ...fakeProfile, daily_calorie_target: calories };
  useAuthStore.getState().setSession({
    access: fakeAccess,
    refresh: fakeRefresh,
    user: mapUserProfileToUser(profile),
  });
  server.use(
    http.get(`${API_BASE_URL}/auth/me/`, () =>
      HttpResponse.json({ data: profile, message: "ok" }),
    ),
    http.get(`${API_BASE_URL}/insights/weekly/`, () =>
      HttpResponse.json({
        data: {
          date_from: "2026-05-13",
          date_to: "2026-05-19",
          days: [
            { date: "2026-05-13", total_calories: 1700, total_protein: 80 },
          ],
          avg_calories: 1700,
          avg_protein: 85,
          avg_carbs: 200,
          avg_fat: 60,
          avg_fiber: 20,
          days_on_target_calories: daysOnTarget,
          days_on_target_protein: daysOnTarget,
          days_logged: 1,
          current_streak: 1,
          alerts: [],
        },
        message: "ok",
      }),
    ),
  );
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <InsightsPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("InsightsPage targets", () => {
  beforeEach(() => {
    localStorage.clear();
    useAuthStore.getState().clearAuth();
  });

  it("never shows a goal the user does not have", async () => {
    renderPage(null, null);
    expect(await screen.findByText("kcal al día")).toBeInTheDocument();
    expect(screen.queryByText(/\bmeta\b/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/2000/)).not.toBeInTheDocument();
  });

  it("shows the user's goal and the days on target", async () => {
    renderPage(1800, 5);
    expect(
      await screen.findByText("kcal al día · meta 1800"),
    ).toBeInTheDocument();
    expect(screen.getByText("Meta 1800")).toBeInTheDocument();
    expect(screen.getAllByText("5 de 7 días en meta")).toHaveLength(2);
  });
});
