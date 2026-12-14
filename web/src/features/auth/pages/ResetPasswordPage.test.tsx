import { screen, render } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";

import ResetPasswordPage from "@/features/auth/pages/ResetPasswordPage";

function renderPage(route: string) {
  return render(
    <MemoryRouter initialEntries={[route]}>
      <ResetPasswordPage />
    </MemoryRouter>,
  );
}

describe("ResetPasswordPage", () => {
  it("requests a password reset email", async () => {
    const user = userEvent.setup();
    renderPage("/reset-password");

    await user.type(screen.getByLabelText("Correo"), "ana@test.com");
    await user.click(screen.getByRole("button", { name: "Enviar enlace" }));

    expect(await screen.findByText("Revisa tu correo.")).toBeInTheDocument();
    expect(screen.getByText("ana@test.com")).toBeInTheDocument();
  });

  it("sets a new password from a valid reset link", async () => {
    const user = userEvent.setup();
    renderPage("/reset-password?uid=valid-uid&token=valid-token");

    await user.type(screen.getByLabelText("Contraseña nueva"), "new-pass-123");
    await user.type(
      screen.getByLabelText("Confirmar contraseña"),
      "new-pass-123",
    );
    await user.click(
      screen.getByRole("button", { name: "Guardar contraseña" }),
    );

    expect(
      await screen.findByText("Contraseña actualizada."),
    ).toBeInTheDocument();
  });

  it("rejects an incomplete reset link", () => {
    renderPage("/reset-password?uid=missing-token");

    expect(
      screen.getByText("El enlace de recuperación está incompleto."),
    ).toBeInTheDocument();
  });
});
