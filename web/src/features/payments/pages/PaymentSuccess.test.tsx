import { describe, expect, it, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { http, HttpResponse } from "msw";

import PaymentSuccess from "@/features/payments/pages/PaymentSuccess";
import { useSubscriptionStore } from "@/features/payments/stores/subscription";
import { server } from "@/test/mocks/server";
import { API_BASE_URL } from "@/shared/api";

function renderAt(url: string) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[url]}>
        <PaymentSuccess />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("PaymentSuccess", () => {
  beforeEach(() => {
    useSubscriptionStore.getState().reset();
  });

  it("shows the Pro success state once the subscription is active", async () => {
    server.use(
      http.get(`${API_BASE_URL}/payments/subscription/`, () =>
        HttpResponse.json({
          data: {
            plan: "pro",
            status: "active",
            is_pro: true,
            current_period_end: null,
          },
        }),
      ),
    );

    renderAt("/payments/success?session_id=cs_test_123");

    await waitFor(() =>
      expect(screen.getByText(/Ya eres Pro/i)).toBeInTheDocument(),
    );
    expect(useSubscriptionStore.getState().plan).toBe("pro");
  });

  it("shows the processing state while the webhook is pending", () => {
    server.use(
      http.get(`${API_BASE_URL}/payments/subscription/`, () =>
        HttpResponse.json({
          data: {
            plan: "free",
            status: "active",
            is_pro: false,
            current_period_end: null,
          },
        }),
      ),
    );

    renderAt("/payments/success?session_id=cs_test_1");

    expect(screen.getByText(/Procesando tu pago/i)).toBeInTheDocument();
  });
});
