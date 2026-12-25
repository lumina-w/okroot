import { describe, expect, it } from "vitest";

import {
  goalPct,
  splitDailyCalories,
  usableGoal,
} from "@/features/diary/lib/nutritionGoals";

describe("nutritionGoals", () => {
  it.each([1200, 1801, 1999, 2347])(
    "splits %i kcal into meals that add up to it",
    (target) => {
      const split = splitDailyCalories(target);
      const total = Object.values(split ?? {}).reduce((a, b) => a + b, 0);
      expect(total).toBe(target);
    },
  );

  it("gives each meal its share", () => {
    expect(splitDailyCalories(2000)).toEqual({
      desayuno: 560,
      almuerzo: 720,
      cena: 520,
      snack: 200,
    });
  });

  it("has no split without a target", () => {
    expect(splitDailyCalories(null)).toBeNull();
  });

  it.each([null, undefined, 0, -5, NaN])("treats %s as no goal", (goal) => {
    expect(usableGoal(goal)).toBeNull();
  });

  it("caps the percentage at 100", () => {
    expect(goalPct(50, 200)).toBe(25);
    expect(goalPct(300, 200)).toBe(100);
  });
});
