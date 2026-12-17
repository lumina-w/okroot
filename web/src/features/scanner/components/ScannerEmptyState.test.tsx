import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";

import { ScannerEmptyState } from "@/features/scanner/components/ScannerEmptyState";

describe("ScannerEmptyState", () => {
  it("calls onOpenCamera when 'Tomar foto' is clicked", () => {
    const onOpenCamera = vi.fn();
    render(
      <ScannerEmptyState
        atFreeLimit={false}
        onOpenCamera={onOpenCamera}
        onOpenUpload={vi.fn()}
        onUpgrade={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByText("Tomar foto"));
    expect(onOpenCamera).toHaveBeenCalledOnce();
  });

  it("calls onOpenUpload when 'Subir imagen' is clicked", () => {
    const onOpenUpload = vi.fn();
    render(
      <ScannerEmptyState
        atFreeLimit={false}
        onOpenCamera={vi.fn()}
        onOpenUpload={onOpenUpload}
        onUpgrade={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByText("Subir imagen"));
    expect(onOpenUpload).toHaveBeenCalledOnce();
  });

  it("disables the capture buttons at the free limit", () => {
    render(
      <ScannerEmptyState
        atFreeLimit={true}
        onOpenCamera={vi.fn()}
        onOpenUpload={vi.fn()}
        onUpgrade={vi.fn()}
      />,
    );
    expect(screen.getByText("Tomar foto").closest("button")).toBeDisabled();
    expect(screen.getByText("Subir imagen").closest("button")).toBeDisabled();
  });

  it("shows the upgrade CTA only at the free limit", () => {
    const { rerender } = render(
      <ScannerEmptyState
        atFreeLimit={false}
        onOpenCamera={vi.fn()}
        onOpenUpload={vi.fn()}
        onUpgrade={vi.fn()}
      />,
    );
    expect(screen.queryByText(/Mejorar a Pro/)).toBeNull();

    rerender(
      <ScannerEmptyState
        atFreeLimit={true}
        onOpenCamera={vi.fn()}
        onOpenUpload={vi.fn()}
        onUpgrade={vi.fn()}
      />,
    );
    expect(screen.getByText(/Mejorar a Pro/)).toBeDefined();
  });

  it("calls onUpgrade when the upgrade CTA is clicked", () => {
    const onUpgrade = vi.fn();
    render(
      <ScannerEmptyState
        atFreeLimit={true}
        onOpenCamera={vi.fn()}
        onOpenUpload={vi.fn()}
        onUpgrade={onUpgrade}
      />,
    );
    fireEvent.click(screen.getByText(/Mejorar a Pro/));
    expect(onUpgrade).toHaveBeenCalledOnce();
  });
});
