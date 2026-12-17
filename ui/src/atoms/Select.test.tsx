import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Select } from "#ui/atoms/Select";

const OPTIONS = [
  { value: "sedentary", label: "Sedentaria" },
  { value: "light", label: "Ligera" },
  { value: "moderate", label: "Moderada" },
  { value: "active", label: "Activa" },
  { value: "very_active", label: "Muy activa" },
] as const;

describe("Select / DropMenu", () => {
  it("opens listbox and flips upward when trigger is near the bottom of the viewport", async () => {
    const user = userEvent.setup();
    const handleChange = vi.fn();

    Object.defineProperty(window, "innerHeight", {
      writable: true,
      configurable: true,
      value: 700,
    });
    Object.defineProperty(window, "innerWidth", {
      writable: true,
      configurable: true,
      value: 390,
    });

    render(
      <Select
        label="Nivel de actividad"
        value="sedentary"
        options={OPTIONS}
        onChange={handleChange}
      />,
    );

    const trigger = screen.getByRole("combobox", {
      name: "Nivel de actividad",
    });

    // Simulate trigger positioned near the bottom (e.g., y = 600 in a 700px viewport)
    vi.spyOn(trigger, "getBoundingClientRect").mockReturnValue({
      top: 600,
      bottom: 652,
      left: 20,
      right: 370,
      width: 350,
      height: 52,
      x: 20,
      y: 600,
      toJSON: () => ({}),
    });

    await user.click(trigger);

    const listbox = screen.getByRole("listbox", {
      name: "Nivel de actividad",
    });
    expect(listbox).toBeInTheDocument();
    // Flipped upward: uses `bottom` positioning instead of `top`
    expect(listbox.style.bottom).toBeTruthy();
    expect(listbox.style.top).toBe("");

    await user.click(screen.getByRole("option", { name: "Activa" }));
    expect(handleChange).toHaveBeenCalled();
  });
});
