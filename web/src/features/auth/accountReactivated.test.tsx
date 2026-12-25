import { beforeEach, describe, expect, it } from "vitest";
import { act, render, renderHook, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { http, HttpResponse } from "msw";
import type { PropsWithChildren } from "react";

import { AccountReactivatedToast } from "@/features/auth/components/AccountReactivatedToast";
import { useAuth } from "@/features/auth/hooks/useAuth";
import LoginPage from "@/features/auth/pages/LoginPage";
import { useAuthStore } from "@/features/auth/stores/auth";
import { useReactivationNoticeStore } from "@/features/auth/stores/reactivationNotice";
import { API_BASE_URL, initAuthBridge } from "@/shared/api";
import { fakeAccess, fakeProfile, fakeRefresh } from "@/test/mocks/handlers";
import { server } from "@/test/mocks/server";

initAuthBridge();

function wrapper({ children }: PropsWithChildren) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
}

function mockSignIn(reactivated: boolean) {
  server.use(
    ...["login", "google", "apple"].map((method) =>
      http.post(`${API_BASE_URL}/auth/${method}/`, () =>
        HttpResponse.json({
          access: fakeAccess,
          refresh: fakeRefresh,
          user: fakeProfile,
          account_reactivated: reactivated,
        }),
      ),
    ),
  );
}

const TEXT = /Cancelamos la eliminación de tu cuenta/;

beforeEach(() => {
  localStorage.clear();
  useAuthStore.getState().clearAuth();
  useReactivationNoticeStore.getState().dismiss();
});

describe("reactivated account", () => {
  it("shows the toast after the redirect and lets the user close it", async () => {
    mockSignIn(true);
    render(
      <MemoryRouter initialEntries={["/login"]}>
        <AccountReactivatedToast />
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="*" element={<p>dentro</p>} />
        </Routes>
      </MemoryRouter>,
      { wrapper },
    );
    await userEvent.type(screen.getByLabelText("Correo"), "ana@test.com");
    await userEvent.type(screen.getByLabelText("Contraseña"), "good-pass");
    await userEvent.click(screen.getByRole("button", { name: "Ingresar" }));
    expect(await screen.findByText("dentro")).toBeInTheDocument();
    expect(screen.getByText(TEXT)).toBeInTheDocument();
    await userEvent.click(
      screen.getByRole("button", { name: "Cerrar mensaje" }),
    );
    expect(screen.queryByText(TEXT)).not.toBeInTheDocument();
  });

  it("covers Google and Apple, and clears on logout", async () => {
    mockSignIn(true);
    const { result } = renderHook(() => useAuth(), { wrapper });
    const visible = () => useReactivationNoticeStore.getState().visible;

    await act(() => result.current.googleLogin({ credential: "c" }));
    expect(visible()).toBe(true);
    await act(() => result.current.logout());
    expect(visible()).toBe(false);
    await act(() =>
      result.current.appleLogin({ identity_token: "t", nonce: "n" }),
    );
    expect(visible()).toBe(true);
  });

  it("stays silent on a normal sign-in", async () => {
    mockSignIn(false);
    const { result } = renderHook(() => useAuth(), { wrapper });
    await act(() => result.current.login({ email: "a@b.co", password: "x" }));
    expect(useReactivationNoticeStore.getState().visible).toBe(false);
  });
});
