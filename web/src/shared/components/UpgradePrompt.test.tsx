import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";

import { UpgradePrompt } from "@/shared/components/UpgradePrompt";

const navigate = vi.fn();
vi.mock("react-router-dom", async () => {
  const actual =
    await vi.importActual<typeof import("react-router-dom")>(
      "react-router-dom",
    );
  return { ...actual, useNavigate: () => navigate };
});

function renderPrompt(open: boolean, onClose = vi.fn()) {
  return render(
    <MemoryRouter>
      <UpgradePrompt open={open} onClose={onClose} />
    </MemoryRouter>,
  );
}

describe("UpgradePrompt", () => {
  it("renders nothing when closed", () => {
    const { container } = renderPrompt(false);
    expect(container).toBeEmptyDOMElement();
  });

  it("shows the scan-limit nudge with an upgrade CTA", () => {
    renderPrompt(true);
    expect(screen.getByText(/límite/i)).toBeInTheDocument();
    expect(screen.getByText(/30 escaneos mensuales/i)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Mejorar a Pro/i }),
    ).toBeInTheDocument();
  });

  it("navigates to /upgrade on CTA click", async () => {
    const onClose = vi.fn();
    renderPrompt(true, onClose);
    await userEvent.click(
      screen.getByRole("button", { name: /Mejorar a Pro/i }),
    );
    expect(onClose).toHaveBeenCalled();
    expect(navigate).toHaveBeenCalledWith("/upgrade");
  });
});
