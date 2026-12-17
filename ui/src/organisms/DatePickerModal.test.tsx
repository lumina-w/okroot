import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { DatePickerModal } from "#ui/organisms/DatePickerModal";

describe("DatePickerModal", () => {
  it("renders trigger with label and formatted date", () => {
    render(
      <DatePickerModal
        label="Fecha de nacimiento"
        value="1997-05-14"
        onChange={vi.fn()}
      />,
    );

    const trigger = screen.getByRole("button", { name: /^Fecha de nacimiento/ });
    expect(trigger).toBeInTheDocument();
    expect(trigger.textContent).toMatch(/14/);
    expect(trigger.textContent).toMatch(/1997/);
  });

  it("opens modal, selects a day, and calls onChange when confirmed", async () => {
    const user = userEvent.setup();
    const handleChange = vi.fn();

    render(
      <DatePickerModal
        label="Seleccionar fecha del diario"
        value="2026-05-19"
        max="2026-05-31"
        onChange={handleChange}
      />,
    );

    await user.click(
      screen.getByRole("button", { name: /^Seleccionar fecha del diario/ }),
    );

    expect(screen.getByRole("dialog")).toBeInTheDocument();

    const day10 = screen.getByRole("button", {
      name: /10 de Mayo de 2026/i,
    });
    await user.click(day10);

    const applyBtn = screen.getByRole("button", { name: /Aplicar fecha/i });
    await user.click(applyBtn);

    expect(handleChange).toHaveBeenCalledWith("2026-05-10");
  });

  it("supports clearing the date when allowClear is enabled", async () => {
    const user = userEvent.setup();
    const handleChange = vi.fn();

    render(
      <DatePickerModal
        label="Fecha de nacimiento"
        value="1997-05-14"
        allowClear
        onChange={handleChange}
      />,
    );

    await user.click(
      screen.getByRole("button", { name: /^Fecha de nacimiento/ }),
    );

    const clearBtn = screen.getByRole("button", { name: /Limpiar/i });
    await user.click(clearBtn);

    expect(handleChange).toHaveBeenCalledWith("");
  });

  it("keeps 'Aplicar fecha' disabled until a date is selected", async () => {
    const user = userEvent.setup();
    const handleChange = vi.fn();

    render(
      <DatePickerModal
        label="Fecha de nacimiento"
        value=""
        allowClear
        max="2026-05-31"
        onChange={handleChange}
      />,
    );

    await user.click(
      screen.getByRole("button", { name: /^Fecha de nacimiento/ }),
    );

    const applyBtn = screen.getByRole("button", { name: /Aplicar fecha/i });
    expect(applyBtn).toBeDisabled();

    const day15 = screen.getByRole("button", {
      name: /15 de Mayo de 2026/i,
    });
    await user.click(day15);

    expect(applyBtn).not.toBeDisabled();
  });
});
