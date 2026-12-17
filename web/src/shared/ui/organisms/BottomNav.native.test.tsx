import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

import { BottomNav } from "@/shared/ui/organisms/BottomNav";
import { useAuthStore } from "@/features/auth/stores/auth";

vi.mock("@/shared/lib/platform", () => ({
  isNativeApp: () => true,
  appPlatform: () => "ios",
  purchasesEnabled: () => false,
}));
vi.mock("@/shared/lib/secureStorage", () => ({
  secureStorage: {
    get: async () => null,
    set: async () => undefined,
    remove: async () => undefined,
  },
}));

function setPro(isPro: boolean) {
  useAuthStore.setState({
    user: {
      id: "u_1",
      email: "ana@test.com",
      name: "Ana",
      conditions: [],
      dietary_restrictions: [],
      tdee_override: null,
      isPro,
    },
  });
}

describe("BottomNav in the native app", () => {
  beforeEach(() => useAuthStore.setState({ user: null }));

  it("shows no Pro tab to free users", () => {
    setPro(false);
    render(
      <MemoryRouter>
        <BottomNav />
      </MemoryRouter>,
    );
    expect(screen.queryByText("Pro")).not.toBeInTheDocument();
    expect(screen.queryByText("Mercado")).not.toBeInTheDocument();
    expect(screen.getByText("Escáner")).toBeInTheDocument();
  });

  it("keeps the Market tab for Pro users", () => {
    setPro(true);
    render(
      <MemoryRouter>
        <BottomNav />
      </MemoryRouter>,
    );
    expect(screen.getByText("Mercado")).toBeInTheDocument();
  });
});
