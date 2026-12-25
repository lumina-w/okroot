import { describe, expect, it } from "vitest";

import { scanConfirmation, scanToMeal } from "@/shared/hooks/scanMeal";

describe("scanToMeal", () => {
  it("rounds to what the API accepts", () => {
    expect(
      scanToMeal(" Yogur ", { kcal: 120.5, protein: 3.25, carbs: 20, fat: 0.04 }),
    ).toEqual({
      foodName: "Yogur",
      estimatedCalories: 121,
      proteinG: "3.3",
      carbsG: "20",
      fatG: "0",
    });
  });

  it("names an unnamed product and caps the length", () => {
    const macros = { kcal: 1, protein: 1, carbs: 1, fat: 1 };
    expect(scanToMeal(null, macros).foodName).toBe("Producto escaneado");
    expect(scanToMeal("a".repeat(300), macros).foodName).toHaveLength(255);
  });
});

describe("scanConfirmation", () => {
  it.each(["no", "caution", "unknown"] as const)("asks for %s", (verdict) => {
    expect(scanConfirmation(verdict)).not.toBeNull();
  });

  it.each(["ok", "needs_complement"] as const)(
    "does not ask for %s",
    (verdict) => {
      expect(scanConfirmation(verdict)).toBeNull();
    },
  );
});
