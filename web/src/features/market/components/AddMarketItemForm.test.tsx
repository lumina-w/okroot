import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { AddMarketItemForm } from "@/features/market/components/AddMarketItemForm";

const FOODS = [
  { id: 1, name: "Plátano", defaultUnit: "unidad" },
  { id: 2, name: "Plátano verde", defaultUnit: "kg" },
  { id: 3, name: "Arroz", defaultUnit: "g" },
];

describe("AddMarketItemForm", () => {
  it("suggests catalog foods ignoring accents and adds the default unit", async () => {
    const onAdd = vi.fn().mockResolvedValue(undefined);
    render(<AddMarketItemForm onAdd={onAdd} baseFoods={FOODS} />);
    const input = screen.getByPlaceholderText("Nombre del producto");
    fireEvent.change(input, { target: { value: "platan" } });
    expect(screen.queryByRole("button", { name: "Arroz" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Plátano verde" }));
    expect(input).toHaveValue("Plátano verde");
    expect(screen.queryByRole("group", { name: "Sugerencias" })).toBeNull();
    fireEvent.click(screen.getByText("Agregar al mercado"));
    await waitFor(() =>
      expect(onAdd).toHaveBeenCalledWith({ name: "Plátano verde", unit: "kg" }),
    );
  });

  it("does not suggest foods already in the market", () => {
    render(
      <AddMarketItemForm
        onAdd={vi.fn()}
        baseFoods={FOODS}
        existingNames={["platano"]}
      />,
    );
    fireEvent.change(screen.getByPlaceholderText("Nombre del producto"), {
      target: { value: "plat" },
    });
    expect(screen.queryByRole("button", { name: "Plátano" })).toBeNull();
    expect(
      screen.getByRole("button", { name: "Plátano verde" }),
    ).toBeInTheDocument();
  });

  it("renders input and button", () => {
    render(<AddMarketItemForm onAdd={vi.fn()} />);
    expect(screen.getByPlaceholderText("Nombre del producto")).toBeDefined();
    expect(screen.getByText("Agregar al mercado")).toBeDefined();
  });

  it("disables submit when input is empty", () => {
    render(<AddMarketItemForm onAdd={vi.fn()} />);
    const btn = screen.getByText("Agregar al mercado");
    expect(btn).toBeDisabled();
  });

  it("enables submit when input has text", () => {
    render(<AddMarketItemForm onAdd={vi.fn()} />);
    const input = screen.getByPlaceholderText("Nombre del producto");
    fireEvent.change(input, { target: { value: "Tomates" } });
    const btn = screen.getByText("Agregar al mercado");
    expect(btn).not.toBeDisabled();
  });

  it("calls onAdd with name and resets input on success", async () => {
    const onAdd = vi.fn().mockResolvedValue(undefined);
    render(<AddMarketItemForm onAdd={onAdd} />);
    const input = screen.getByPlaceholderText("Nombre del producto");
    fireEvent.change(input, { target: { value: "Tomates" } });
    fireEvent.click(screen.getByText("Agregar al mercado"));
    await waitFor(() => expect(onAdd).toHaveBeenCalledWith({ name: "Tomates" }));
    expect(input).toHaveValue("");
  });

  it("does not call onAdd when input is only whitespace", () => {
    const onAdd = vi.fn();
    render(<AddMarketItemForm onAdd={onAdd} />);
    const input = screen.getByPlaceholderText("Nombre del producto");
    fireEvent.change(input, { target: { value: "   " } });
    fireEvent.click(screen.getByText("Agregar al mercado"));
    expect(onAdd).not.toHaveBeenCalled();
  });
});
