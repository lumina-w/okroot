import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";

import { ScannerErrorAlert } from "@/features/scanner/components/ScannerErrorAlert";

describe("ScannerErrorAlert", () => {
  it("renders the message with an alert role", () => {
    render(<ScannerErrorAlert message="Imagen inválida: muy pesada" />);
    expect(screen.getByRole("alert").textContent).toBe(
      "Imagen inválida: muy pesada",
    );
  });
});
