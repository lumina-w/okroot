import { beforeEach, describe, expect, it } from "vitest";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { http, HttpResponse } from "msw";

import ConfirmEmailPage from "@/features/auth/pages/ConfirmEmailPage";
import ProfilePage from "@/features/auth/pages/ProfilePage";
import { mapUserProfileToUser } from "@/features/auth/mappers/userMapper";
import { useAuthStore } from "@/features/auth/stores/auth";
import type { UserProfile } from "@/features/auth/types/auth";
import { API_BASE_URL, initAuthBridge } from "@/shared/api";
import { fakeAccess, fakeProfile, fakeRefresh } from "@/test/mocks/handlers";
import { server } from "@/test/mocks/server";

initAuthBridge();

let profile: UserProfile;
let client: QueryClient;

function signIn(patch: Partial<UserProfile> = {}) {
  profile = { ...fakeProfile, ...patch };
  useAuthStore.getState().setSession({
    access: fakeAccess,
    refresh: fakeRefresh,
    user: mapUserProfileToUser(profile),
  });
}

function renderPage(element: React.ReactNode, entry = "/profile") {
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[entry]}>{element}</MemoryRouter>
    </QueryClientProvider>,
  );
}

function mockResend(body: Record<string, unknown>, status = 200) {
  server.use(
    http.post(`${API_BASE_URL}/auth/resend-confirmation/`, () =>
      HttpResponse.json(body, { status }),
    ),
  );
}

const resendButton = () => screen.getByRole("button", { name: "Reenviar correo" });

beforeEach(() => {
  localStorage.clear();
  useAuthStore.getState().clearAuth();
  server.use(
    http.get(`${API_BASE_URL}/auth/me/`, () =>
      HttpResponse.json({ data: profile, message: "ok" }),
    ),
    http.patch(`${API_BASE_URL}/auth/profile/`, async ({ request }) => {
      const body = (await request.json()) as Partial<UserProfile>;
      const emailChanged = body.email !== profile.email;
      profile = {
        ...profile,
        ...body,
        ...(emailChanged ? { is_email_verified: false } : {}),
      };
      return HttpResponse.json({ data: profile, message: "ok" });
    }),
  );
});

describe("email confirmation notice", () => {
  it("stays hidden when the payload does not carry the field", () => {
    signIn();
    renderPage(<ProfilePage />);
    expect(screen.queryByText(/pendiente de confirmación/)).not.toBeInTheDocument();
  });

  it("resends the email", async () => {
    signIn({ is_email_verified: false });
    renderPage(<ProfilePage />);
    await userEvent.click(resendButton());
    expect(
      await screen.findByText(/Enviamos un nuevo enlace a ana@test.com/),
    ).toBeInTheDocument();
  });

  it("refreshes the user when the email was already verified", async () => {
    signIn({ is_email_verified: false });
    mockResend({ data: { sent: false }, message: "ok" });
    renderPage(<ProfilePage />);
    await waitFor(() => expect(client.isFetching()).toBe(0));
    profile = { ...profile, is_email_verified: true };
    await userEvent.click(resendButton());
    expect(
      await screen.findByText("Tu correo ya está confirmado."),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(useAuthStore.getState().user?.isEmailVerified).toBe(true),
    );
  });

  it.each([
    [429, { detail: "Request was throttled." }, /Intenta de nuevo en una hora/],
    [
      502,
      { error: "Email not sent", detail: "El servicio de correo falló." },
      "El servicio de correo falló.",
    ],
    [500, { error: "Boom" }, /No pudimos enviar el correo/],
  ])("explains a %i and lets the user retry", async (status, body, message) => {
    signIn({ is_email_verified: false });
    mockResend(body, status);
    renderPage(<ProfilePage />);
    await userEvent.click(resendButton());
    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(resendButton()).toBeEnabled();
  });
});

describe("ConfirmEmailPage", () => {
  const url = "/confirm-email?uid=u&token=t";
  beforeEach(() => {
    server.use(
      http.post(`${API_BASE_URL}/auth/confirm-email/`, () =>
        HttpResponse.json({ data: null, message: "ok" }),
      ),
    );
  });

  it("refreshes the user of an open session", async () => {
    signIn({ is_email_verified: false });
    profile = { ...profile, is_email_verified: true };
    renderPage(<ConfirmEmailPage />, url);
    expect(await screen.findByText("Correo confirmado.")).toBeInTheDocument();
    await waitFor(() =>
      expect(useAuthStore.getState().user?.isEmailVerified).toBe(true),
    );
  });

  it("succeeds without a session and does not load a profile", async () => {
    renderPage(<ConfirmEmailPage />, url);
    expect(await screen.findByText("Correo confirmado.")).toBeInTheDocument();
    expect(useAuthStore.getState().user).toBeNull();
  });
});

describe("ProfilePage form", () => {
  const save = () =>
    screen.getByRole("button", { name: "Guardar cambios del perfil" });

  it("saves the local ingredients preference and refreshes the recipes", async () => {
    signIn();
    renderPage(<ProfilePage />);
    client.setQueryData(["recipes", {}], { results: [] });
    client.setQueryData(["market", "base"], []);
    await userEvent.click(screen.getByRole("tab", { name: "Sobre okroot" }));
    const box = screen.getByRole("checkbox", { name: /ingredientes locales/ });
    expect(box).not.toBeChecked();
    expect(save()).toBeDisabled();
    await userEvent.click(box);
    await userEvent.click(save());
    expect(await screen.findByText("Cambios guardados")).toBeInTheDocument();
    expect(profile.prefer_local_ingredients).toBe(true);
    expect(client.getQueryState(["recipes", {}])?.isInvalidated).toBe(true);
    expect(client.getQueryState(["market", "base"])?.isInvalidated).toBe(true);
  });

  it("says the new address is pending, without claiming an email was sent", async () => {
    signIn({ is_email_verified: true });
    renderPage(<ProfilePage />);
    const email = screen.getByLabelText("Correo");
    await userEvent.clear(email);
    await userEvent.type(email, "nueva@test.com");
    await userEvent.click(save());
    expect(
      await screen.findByText(
        /Tu nuevo correo nueva@test.com está pendiente de confirmación/,
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText(/enviamos/i)).not.toBeInTheDocument();
    expect(resendButton()).toBeInTheDocument();
  });

  it("keeps unsaved edits when the user is refreshed", async () => {
    signIn({ weight_kg: 60 });
    renderPage(<ProfilePage />);
    await waitFor(() => expect(client.isFetching()).toBe(0));
    const weight = screen.getByLabelText("Peso");
    await userEvent.clear(weight);
    await userEvent.type(weight, "72");
    act(() =>
      useAuthStore
        .getState()
        .setUser(mapUserProfileToUser({ ...profile, is_pro: true })),
    );
    expect(weight).toHaveValue(72);
    expect(save()).toBeEnabled();
  });

  it("follows a refreshed user in the selected unit without edits", async () => {
    signIn({ weight_kg: 60 });
    renderPage(<ProfilePage />);
    await waitFor(() => expect(client.isFetching()).toBe(0));
    await userEvent.click(screen.getByRole("button", { name: "lb" }));
    act(() =>
      useAuthStore
        .getState()
        .setUser(mapUserProfileToUser({ ...profile, weight_kg: 70 })),
    );
    expect(screen.getByLabelText("Peso")).toHaveValue(154.3);
    expect(save()).toBeDisabled();
  });

  it.each([
    { weight_kg: 60, height_cm: 165, lb: 132.3, m: 1.65 },
    { weight_kg: 62.35, height_cm: 165.5, lb: 137.5, m: 1.66 },
  ])(
    "keeps the stored measures when only the unit changes ($height_cm cm)",
    async ({ weight_kg, height_cm, lb, m }) => {
      signIn({ weight_kg, height_cm });
      renderPage(<ProfilePage />);
      await waitFor(() => expect(client.isFetching()).toBe(0));
      const press = (name: string) =>
        userEvent.click(screen.getByRole("button", { name }));

      await press("lb");
      await press("m");
      expect(screen.getByLabelText("Peso")).toHaveValue(lb);
      expect(screen.getByLabelText("Altura")).toHaveValue(m);
      expect(save()).toBeDisabled();

      await userEvent.type(screen.getByLabelText("Nombre"), " B");
      await userEvent.click(save());
      await screen.findByText("Cambios guardados");
      expect(profile).toMatchObject({ name: "Ana B", weight_kg, height_cm });

      await press("kg");
      await press("cm");
      expect(screen.getByLabelText("Peso")).toHaveValue(weight_kg);
      expect(screen.getByLabelText("Altura")).toHaveValue(height_cm);
    },
  );

  it("saves a height edited in metres", async () => {
    signIn({ height_cm: 165 });
    renderPage(<ProfilePage />);
    await waitFor(() => expect(client.isFetching()).toBe(0));
    await userEvent.click(screen.getByRole("button", { name: "m" }));
    const height = screen.getByLabelText("Altura");
    await userEvent.clear(height);
    await userEvent.type(height, "1.72");
    await userEvent.click(save());
    await screen.findByText("Cambios guardados");
    expect(profile.height_cm).toBe(172);
  });
});
