import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";

import { ScannerLoadingState } from "@/features/scanner/components/ScannerLoadingState";

describe("ScannerLoadingState", () => {
  it("renders the analyzing status", () => {
    render(<ScannerLoadingState />);
    expect(screen.getByRole("status", { name: /Analizando/ })).toBeDefined();
    expect(screen.getByText("Analizando con IA…")).toBeDefined();
  });
});
