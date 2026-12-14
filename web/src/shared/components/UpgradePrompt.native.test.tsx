import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";

import { UpgradePrompt } from "@/shared/components/UpgradePrompt";

vi.mock("@/shared/lib/platform", () => ({
  isNativeApp: () => true,
  appPlatform: () => "android",
  purchasesEnabled: () => false,
}));

describe("UpgradePrompt in the native app", () => {
  it("informs about the limit without any upgrade call to action", async () => {
    const onClose = vi.fn();
    render(
      <MemoryRouter>
        <UpgradePrompt open onClose={onClose} />
      </MemoryRouter>,
    );

    expect(screen.getByText(/se renueva el próximo mes/i)).toBeInTheDocument();
    expect(screen.queryByText(/mejora/i)).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /mejorar a pro/i }),
    ).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Entendido" }));
    expect(onClose).toHaveBeenCalled();
  });
});
