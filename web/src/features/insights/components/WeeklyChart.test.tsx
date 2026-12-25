import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";

import { WeeklyChart } from "@/features/insights/components/WeeklyChart";

const day = (date: string, totalCalories: number) => ({
  date,
  totalCalories,
  totalProtein: 0,
});

describe("WeeklyChart", () => {
  it("draws the goal line and marks days over it", () => {
    const { container } = render(
      <WeeklyChart days={[day("2026-05-13", 2500)]} calorieTarget={1800} />,
    );
    expect(screen.getByText("Meta 1800")).toBeInTheDocument();
    expect(container.querySelector(".border-dashed")).not.toBeNull();
    expect(container.querySelector(".bg-warning-fill")).not.toBeNull();
  });

  it("omits the goal and never marks a day as over without a target", () => {
    const { container } = render(
      <WeeklyChart days={[day("2026-05-13", 2500)]} calorieTarget={null} />,
    );
    expect(screen.queryByText(/Meta/)).not.toBeInTheDocument();
    expect(container.querySelector(".border-dashed")).toBeNull();
    expect(container.querySelector(".bg-warning-fill")).toBeNull();
  });

  it("renders an empty week without a target", () => {
    const { container } = render(<WeeklyChart days={[day("2026-05-13", 0)]} />);
    expect(container.innerHTML).not.toContain("NaN");
  });
});
