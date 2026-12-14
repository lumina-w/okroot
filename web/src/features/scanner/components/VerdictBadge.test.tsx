import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";

import { VerdictBadge } from "@/features/scanner/components/VerdictBadge";

describe("VerdictBadge", () => {
  it("renders the ok pill", () => {
    render(<VerdictBadge verdict="ok" />);
    expect(screen.getByText("Apto")).toBeDefined();
  });

  it("renders the no pill", () => {
    render(<VerdictBadge verdict="no" />);
    expect(screen.getByText("No apto")).toBeDefined();
  });

  it("renders the caution pill", () => {
    render(<VerdictBadge verdict="caution" />);
    expect(screen.getByText("Cuidado")).toBeDefined();
  });

  it("renders the unknown pill", () => {
    render(<VerdictBadge verdict="unknown" />);
    expect(screen.getByText("Sin datos")).toBeDefined();
  });
});
