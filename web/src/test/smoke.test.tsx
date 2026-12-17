import { describe, it, beforeEach, vi } from "vitest";
import { render } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { PropsWithChildren } from "react";

import { initAuthBridge } from "@/shared/api";
import { useAuthStore } from "@/features/auth/stores/auth";

import LoginPage from "@/features/auth/pages/LoginPage";
import ScannerPage from "@/features/scanner/pages/ScannerPage";
import RecetasPage from "@/features/recipes/pages/RecetasPage";
import MercadoPage from "@/features/market/pages/MercadoPage";
import NotFoundPage from "@/shared/pages/NotFoundPage";

initAuthBridge();

const fakeAuth = {
  access:
    "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJleHAiOjk5OTk5OTk5OTksInVzZXJfaWQiOiJ1XzEifQ.sig",
  refresh: "refresh.test",
  user: {
    id: "u_1",
    email: "ana@test.com",
    name: "Ana",
    conditions: [],
    dietary_restrictions: [],
    tdee_override: null,
    isPro: false,
  },
};

function TestWrapper({
  children,
  route = "/",
}: PropsWithChildren<{ route?: string }>) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  return (
    <MemoryRouter initialEntries={[route]}>
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    </MemoryRouter>
  );
}

describe("Smoke tests — key pages render without crashing", () => {
  beforeEach(() => {
    window.google = {
      accounts: {
        id: {
          initialize: vi.fn(),
          renderButton: vi.fn(),
        },
      },
    };
    localStorage.clear();
    useAuthStore.getState().clearAuth();
    useAuthStore.getState().setSession(fakeAuth);
  });

  it("LoginPage renders without crashing", () => {
    render(<LoginPage />, {
      wrapper: (props) => <TestWrapper route="/login" {...props} />,
    });
  });

  it("ScannerPage renders without crashing", () => {
    render(<ScannerPage />, {
      wrapper: (props) => <TestWrapper route="/scanner" {...props} />,
    });
  });

  it("RecetasPage renders without crashing", () => {
    render(<RecetasPage />, {
      wrapper: (props) => <TestWrapper route="/recipes" {...props} />,
    });
  });

  it("MercadoPage renders without crashing", () => {
    render(<MercadoPage />, {
      wrapper: (props) => <TestWrapper route="/market" {...props} />,
    });
  });

  it("NotFoundPage renders without crashing", () => {
    render(<NotFoundPage />, {
      wrapper: (props) => <TestWrapper route="/404" {...props} />,
    });
  });
});
