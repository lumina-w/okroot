import { beforeEach, describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";

import DiarioPage from "@/features/diary/pages/DiarioPage";
import { useAuthStore } from "@/features/auth/stores/auth";
import { mapUserProfileToUser } from "@/features/auth/mappers/userMapper";
import { initAuthBridge } from "@/shared/api";
import { fakeProfile } from "@/test/mocks/handlers";
import type { User } from "@/shared/types";
import { goOffline, goOnline } from "@/test/offline";

initAuthBridge();

function renderPage(goals: Pick<User, "dailyCalorieTarget" | "macroTargets">) {
  useAuthStore.getState().setSession({
    access: "access.tok",
    refresh: "refresh.tok",
    user: { ...mapUserProfileToUser(fakeProfile), ...goals },
  });
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <MemoryRouter>
        <DiarioPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("DiarioPage goals", () => {
  beforeEach(() => {
    useAuthStore.getState().clearAuth();
  });

  it("uses the user's own calorie and macro targets", async () => {
    renderPage({
      dailyCalorieTarget: 2000,
      macroTargets: { proteinG: 120, carbsG: 250, fatG: 58 },
    });

    expect(
      await screen.findByRole("progressbar", {
        name: "120 de 2000 kcal consumidas",
      }),
    ).toHaveAttribute("aria-valuenow", "6");
    expect(
      screen.getByRole("progressbar", { name: "Prot: 3 de 120 g" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Restan")).toBeInTheDocument();
    expect(screen.getByLabelText(/ de 560 kcal consumidas/)).toBeInTheDocument();
  });

  it("shows only what was consumed without targets", async () => {
    renderPage({ dailyCalorieTarget: null, macroTargets: null });

    await screen.findByLabelText("Macros del día");
    expect(screen.queryByRole("progressbar")).toBeNull();
    expect(screen.queryByText("Restan")).toBeNull();
    expect(screen.queryByLabelText(/ de \d+ kcal/)).toBeNull();
    expect(document.body.textContent).not.toMatch(/NaN|Infinity|null/);
  });

  it("keeps the calorie goal when only the macro targets are missing", async () => {
    renderPage({ dailyCalorieTarget: 2000, macroTargets: null });

    await screen.findByLabelText("Macros del día");
    expect(screen.getAllByRole("progressbar")).toHaveLength(1);
  });

  it("opens a logged meal for editing", async () => {
    renderPage({ dailyCalorieTarget: 2000, macroTargets: null });

    await screen.findByLabelText("Macros del día");
    for (const toggle of screen.getAllByRole("button", { expanded: false }))
      if (toggle.id.startsWith("meal-")) fireEvent.click(toggle);
    fireEvent.click(await screen.findByRole("button", { name: /^Editar / }));
    expect(
      await screen.findByRole("dialog", { name: "Editar comida" }),
    ).toBeInTheDocument();
  });

  it("does not present a day it never downloaded as an empty one", async () => {
    goOffline();
    try {
      renderPage({ dailyCalorieTarget: 2000, macroTargets: null });
      expect(await screen.findByText(/Sin conexión/)).toBeInTheDocument();
    } finally {
      goOnline();
    }
  });
});
