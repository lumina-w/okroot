import { beforeEach, describe, expect, it } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { http, HttpResponse } from "msw";

import OnboardingPage from "@/features/auth/pages/OnboardingPage";
import { ME_QUERY_KEY } from "@/features/auth/hooks/useAuth";
import { API_BASE_URL, initAuthBridge } from "@/shared/api";
import { useAuthStore } from "@/features/auth/stores/auth";
import { mapUserProfileToUser } from "@/features/auth/mappers/userMapper";
import type { User } from "@/features/auth/types/auth";
import { fakeAccess, fakeProfile, fakeRefresh } from "@/test/mocks/handlers";
import { server } from "@/test/mocks/server";

initAuthBridge();

describe("OnboardingPage", () => {
  beforeEach(() => {
    localStorage.clear();
    useAuthStore.getState().clearAuth();
  });

  it("puts the computed targets in the store and in the cached profile", async () => {
    const user = userEvent.setup();
    const before = mapUserProfileToUser({
      ...fakeProfile,
      onboarding_complete: false,
    });
    useAuthStore.getState().setSession({
      access: fakeAccess,
      refresh: fakeRefresh,
      user: before,
    });
    server.use(
      http.get(`${API_BASE_URL}/auth/me/`, () =>
        HttpResponse.json({
          data: {
            ...fakeProfile,
            daily_calorie_target: 1800,
            macro_targets: { protein_g: 72, carbs_g: 225, fat_g: 68 },
          },
          message: "ok",
        }),
      ),
    );
    const client = new QueryClient();
    client.setQueryData(ME_QUERY_KEY, before);
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <OnboardingPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    const next = () => screen.getByRole("button", { name: /continuar|siguiente/i });
    await user.click(next());
    await user.click(next());
    const [age, weight, height] = screen.getAllByRole("spinbutton");
    await user.type(age, "30");
    await user.type(weight, "60");
    await user.type(height, "165");
    await user.click(next());

    const expected = { proteinG: 72, carbsG: 225, fatG: 68 };
    await waitFor(() =>
      expect(useAuthStore.getState().user?.macroTargets).toEqual(expected),
    );
    expect(client.getQueryData<User>(ME_QUERY_KEY)?.macroTargets).toEqual(
      expected,
    );
  });
});
