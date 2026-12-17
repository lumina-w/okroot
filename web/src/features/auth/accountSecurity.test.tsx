import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";

import { API_BASE_URL } from "@/shared/api";
import { ProtectedRoute } from "@/shared/components/ProtectedRoute";
import { useAuthStore } from "@/features/auth/stores/auth";
import { mapUserProfileToUser } from "@/features/auth/mappers/userMapper";
import { DeleteAccountSection } from "@/features/auth/components/DeleteAccountSection";
import SetPasswordPage from "@/features/auth/pages/SetPasswordPage";
import type { User } from "@/features/auth/types/auth";
import {
  fakeAccess,
  fakeProfile,
  fakeRefresh,
  fakeUser,
} from "@/test/mocks/handlers";
import { server } from "@/test/mocks/server";

function signIn(user: Partial<User> = {}) {
  useAuthStore.getState().setSession({
    access: fakeAccess,
    refresh: fakeRefresh,
    user: { ...fakeUser, onboardingComplete: true, ...user },
  });
}

function LocationProbe() {
  const location = useLocation();
  const state = location.state as { deletionScheduledFor?: string } | null;
  return (
    <p>
      at:{location.pathname}
      {state?.deletionScheduledFor
        ? ` until:${state.deletionScheduledFor}`
        : ""}
    </p>
  );
}

function renderApp(initial: string, element: React.ReactNode) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[initial]}>
        <Routes>
          <Route
            path="/set-password"
            element={
              <ProtectedRoute>
                <SetPasswordPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/profile"
            element={<ProtectedRoute>{element}</ProtectedRoute>}
          />
          <Route path="*" element={<LocationProbe />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("mapUserProfileToUser", () => {
  it("defaults hasPassword to true when the field is missing", () => {
    expect(mapUserProfileToUser(fakeProfile).hasPassword).toBe(true);
    expect(
      mapUserProfileToUser({ ...fakeProfile, has_password: false }).hasPassword,
    ).toBe(false);
  });
});

describe("mandatory password for social accounts", () => {
  it("sends an account without password to /set-password", async () => {
    signIn({ hasPassword: false });
    server.use(
      http.get(`${API_BASE_URL}/auth/me/`, () =>
        HttpResponse.json({
          data: { ...fakeProfile, has_password: false },
          message: "ok",
        }),
      ),
    );
    renderApp("/profile", <p>perfil</p>);

    expect(
      await screen.findByRole("heading", { name: "Crea tu contraseña." }),
    ).toBeInTheDocument();
    expect(screen.queryByText("perfil")).not.toBeInTheDocument();
  });

  it("does not block when hasPassword is unknown", () => {
    signIn();
    renderApp("/profile", <p>perfil</p>);
    expect(screen.getByText("perfil")).toBeInTheDocument();
  });

  it("creates the password and continues to the requested page", async () => {
    const user = userEvent.setup();
    signIn({ hasPassword: false });
    let sent: unknown = null;
    server.use(
      http.get(`${API_BASE_URL}/auth/me/`, () =>
        HttpResponse.json({
          data: { ...fakeProfile, has_password: false },
          message: "ok",
        }),
      ),
      http.post(`${API_BASE_URL}/auth/set-password/`, async ({ request }) => {
        sent = await request.json();
        return HttpResponse.json({
          data: { ...fakeProfile, has_password: true },
          message: "Password set.",
        });
      }),
    );
    renderApp("/profile", <p>perfil</p>);

    await user.type(
      await screen.findByLabelText("Contraseña"),
      "Clave-segura-2026",
    );
    await user.type(
      screen.getByLabelText("Confirmar contraseña"),
      "Clave-segura-2026",
    );
    await user.click(
      screen.getByRole("button", { name: "Guardar y continuar" }),
    );

    expect(await screen.findByText("perfil")).toBeInTheDocument();
    expect(sent).toEqual({ password: "Clave-segura-2026" });
    expect(useAuthStore.getState().user?.hasPassword).toBe(true);
  });
});

describe("DeleteAccountSection", () => {
  async function openSheet() {
    const user = userEvent.setup();
    signIn({ hasPassword: true });
    server.use(
      http.get(`${API_BASE_URL}/auth/me/`, () =>
        HttpResponse.json({
          data: { ...fakeProfile, has_password: true },
          message: "ok",
        }),
      ),
    );
    renderApp("/profile", <DeleteAccountSection />);
    await user.click(screen.getByRole("button", { name: "Eliminar cuenta" }));
    return user;
  }

  it("shows an error on a wrong password and keeps the session", async () => {
    server.use(
      http.post(`${API_BASE_URL}/auth/delete-account/`, () =>
        HttpResponse.json(
          {
            error: "Invalid password",
            detail: "La contraseña no es correcta.",
          },
          { status: 403 },
        ),
      ),
    );
    const user = await openSheet();

    await user.type(screen.getByLabelText("Contraseña"), "mala");
    await user.click(
      screen.getByRole("button", { name: "Eliminar mi cuenta" }),
    );

    expect(
      await screen.findByText("La contraseña no es correcta."),
    ).toBeInTheDocument();
    expect(useAuthStore.getState().access).toBe(fakeAccess);
  });

  it("schedules the deletion, clears the session and goes to login", async () => {
    server.use(
      http.post(`${API_BASE_URL}/auth/delete-account/`, () =>
        HttpResponse.json(
          {
            data: { deletion_scheduled_for: "2026-12-17T10:00:00Z" },
            message: "Account scheduled for deletion.",
          },
          { status: 202 },
        ),
      ),
    );
    const user = await openSheet();

    await user.type(screen.getByLabelText("Contraseña"), "Clave-segura-2026");
    await user.click(
      screen.getByRole("button", { name: "Eliminar mi cuenta" }),
    );

    expect(
      await screen.findByText("at:/login until:2026-12-17T10:00:00.000Z"),
    ).toBeInTheDocument();
    expect(useAuthStore.getState().access).toBeNull();
  });
});
