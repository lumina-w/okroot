import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MarketItemCard } from "@/features/market/components/MarketItemCard";
import type { MarketItem } from "@/features/market/types/market";

const baseItem: MarketItem = {
  id: 1,
  name: "Pechuga de pollo",
  quantity: 1,
  unit: "kg",
  category: "proteinas",
  isRotative: false,
  rotationIndex: null,
  bought: false,
  source: "ai",
};

describe("MarketItemCard", () => {
  it("renders item name", () => {
    render(
      <MarketItemCard item={baseItem} onToggleBought={vi.fn()} onDelete={vi.fn()} />,
    );
    expect(screen.getByText("Pechuga de pollo")).toBeDefined();
  });

  it("renders quantity and unit when present", () => {
    render(
      <MarketItemCard item={baseItem} onToggleBought={vi.fn()} onDelete={vi.fn()} />,
    );
    expect(screen.getByText("1 kg")).toBeDefined();
  });

  it("does not render quantity line when both are null", () => {
    const item: MarketItem = { ...baseItem, quantity: null, unit: null };
    render(
      <MarketItemCard item={item} onToggleBought={vi.fn()} onDelete={vi.fn()} />,
    );
    expect(screen.queryByText("1 kg")).toBeNull();
  });

  it("shows line-through when bought", () => {
    const item: MarketItem = { ...baseItem, bought: true };
    render(
      <MarketItemCard item={item} onToggleBought={vi.fn()} onDelete={vi.fn()} />,
    );
    const name = screen.getByText("Pechuga de pollo");
    expect(name.className).toContain("line-through");
  });

  it("shows opacity-50 when bought", () => {
    const item: MarketItem = { ...baseItem, bought: true };
    const { container } = render(
      <MarketItemCard item={item} onToggleBought={vi.fn()} onDelete={vi.fn()} />,
    );
    expect(container.firstChild).toBeDefined();
    const card = container.firstElementChild as HTMLElement;
    expect(card.className).toContain("opacity-50");
  });

  it("calls onToggleBought when checkbox clicked", () => {
    const onToggle = vi.fn();
    render(
      <MarketItemCard item={baseItem} onToggleBought={onToggle} onDelete={vi.fn()} />,
    );
    const checkbox = screen.getByRole("button", { name: /Marcar como comprado/ });
    fireEvent.click(checkbox);
    expect(onToggle).toHaveBeenCalledWith(1, true);
  });

  it("calls onDelete when delete button clicked", () => {
    const onDelete = vi.fn();
    render(
      <MarketItemCard item={baseItem} onToggleBought={vi.fn()} onDelete={onDelete} />,
    );
    const deleteBtn = screen.getByRole("button", { name: /Eliminar Pechuga/ });
    fireEvent.click(deleteBtn);
    expect(onDelete).toHaveBeenCalledWith(1);
  });

  it("shows RotateCcw icon for rotative items", () => {
    const item: MarketItem = { ...baseItem, isRotative: true };
    render(
      <MarketItemCard item={item} onToggleBought={vi.fn()} onDelete={vi.fn()} />,
    );
    expect(screen.getByLabelText("Ítem rotativo")).toBeDefined();
  });

  it("does not show RotateCcw for non-rotative items", () => {
    render(
      <MarketItemCard item={baseItem} onToggleBought={vi.fn()} onDelete={vi.fn()} />,
    );
    expect(screen.queryByLabelText("Ítem rotativo")).toBeNull();
  });

  it("renders source badge when source is present", () => {
    render(
      <MarketItemCard item={baseItem} onToggleBought={vi.fn()} onDelete={vi.fn()} />,
    );
    expect(screen.getByText("ai")).toBeDefined();
  });
});
