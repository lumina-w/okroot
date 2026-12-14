import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { DeleteAccountSection } from "@/features/auth/components/DeleteAccountSection";

const mockDeleteAccount = vi.fn();
const mockNavigate = vi.fn();

vi.mock("react-router-dom", async () => {
  const actual = await vi.importActual<typeof import("react-router-dom")>(
    "react-router-dom",
  );
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

vi.mock("@/features/auth/hooks/useAuth", () => ({
  useAuth: () => ({
    deleteAccount: mockDeleteAccount,
    deleteAccountMutation: { isPending: false },
  }),
}));

describe("DeleteAccountSection", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("keeps 'Eliminar mi cuenta' disabled until a password is typed", async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <DeleteAccountSection />
      </MemoryRouter>,
    );

    await user.click(screen.getByRole("button", { name: "Eliminar cuenta" }));

    const confirmBtn = screen.getByRole("button", {
      name: /Eliminar mi cuenta/i,
    });
    expect(confirmBtn).toBeDisabled();

    const passwordInput = screen.getByLabelText("Contraseña");
    await user.type(passwordInput, "   ");
    expect(confirmBtn).toBeDisabled();

    await user.clear(passwordInput);
    await user.type(passwordInput, "MiClaveSegura123!");
    expect(confirmBtn).not.toBeDisabled();
  });

  it("shows error when backend rejects wrong password (403) and redirects when correct", async () => {
    const user = userEvent.setup();
    mockDeleteAccount.mockRejectedValueOnce({
      status: 403,
      code: "forbidden",
      message: "La contraseña no es correcta.",
    });

    render(
      <MemoryRouter>
        <DeleteAccountSection />
      </MemoryRouter>,
    );

    await user.click(screen.getByRole("button", { name: "Eliminar cuenta" }));

    const passwordInput = screen.getByLabelText("Contraseña");
    await user.type(passwordInput, "ClaveIncorrecta123");

    const confirmBtn = screen.getByRole("button", {
      name: /Eliminar mi cuenta/i,
    });
    await user.click(confirmBtn);

    expect(mockDeleteAccount).toHaveBeenCalledWith({
      password: "ClaveIncorrecta123",
    });
    expect(
      await screen.findByText("La contraseña no es correcta."),
    ).toBeInTheDocument();
    expect(mockNavigate).not.toHaveBeenCalled();

    // Now type the right password
    const scheduledDate = new Date("2026-12-27T00:00:00Z");
    mockDeleteAccount.mockResolvedValueOnce({
      deletionScheduledFor: scheduledDate,
    });

    await user.clear(passwordInput);
    await user.type(passwordInput, "ClaveCorrecta123!");
    await user.click(confirmBtn);

    expect(mockDeleteAccount).toHaveBeenCalledWith({
      password: "ClaveCorrecta123!",
    });
    expect(mockNavigate).toHaveBeenCalledWith("/login", {
      replace: true,
      state: { deletionScheduledFor: scheduledDate.toISOString() },
    });
  });
});
