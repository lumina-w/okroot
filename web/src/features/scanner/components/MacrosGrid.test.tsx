import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";

import { MacrosGrid } from "@/features/scanner/components/MacrosGrid";

describe("MacrosGrid", () => {
  it("renders nothing when macros is undefined", () => {
    const { container } = render(<MacrosGrid macros={undefined} />);
    expect(container.firstChild).toBeNull();
  });

  it("renders all four macro values", () => {
    render(
      <MacrosGrid macros={{ kcal: 120, protein: 3, carbs: 20, fat: 2 }} />,
    );
    expect(screen.getByText("120")).toBeDefined();
    expect(screen.getByText("3 g")).toBeDefined();
    expect(screen.getByText("20 g")).toBeDefined();
    expect(screen.getByText("2 g")).toBeDefined();
  });

  it("exposes an accessible label for the grid", () => {
    render(<MacrosGrid macros={{ kcal: 100, protein: 1, carbs: 1, fat: 1 }} />);
    expect(screen.getByLabelText("Macros estimados")).toBeDefined();
  });
});
