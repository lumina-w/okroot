import { describe, it, expect } from "vitest";

import {
  annotateRotation,
  currentWeekNumber,
  rotationPick,
  visibleItems,
} from "@/features/shopping/lib/shoppingRotation";
import type { ShoppingItem } from "@/features/shopping/types/shopping";

function item(overrides: Partial<ShoppingItem> & { id: number }): ShoppingItem {
  return {
    name: overrides.name ?? `item-${overrides.id}`,
    quantity: 1,
    unit: "u",
    category: "otros",
    checked: false,
    ...overrides,
  };
}

describe("rotationPick", () => {
  it("cycles within the group size", () => {
    expect(rotationPick(3, 0)).toBe(0);
    expect(rotationPick(3, 1)).toBe(1);
    expect(rotationPick(3, 2)).toBe(2);
    expect(rotationPick(3, 3)).toBe(0);
    expect(rotationPick(3, 4)).toBe(1);
  });

  it("handles negatives and zero size", () => {
    expect(rotationPick(3, -1)).toBe(2);
    expect(rotationPick(0, 5)).toBe(0);
  });
});

describe("currentWeekNumber", () => {
  it("increments by one each week from the reference Monday", () => {
    expect(currentWeekNumber(Date.UTC(2024, 0, 1))).toBe(0);
    expect(currentWeekNumber(Date.UTC(2024, 0, 8))).toBe(1);
    expect(currentWeekNumber(Date.UTC(2024, 0, 15))).toBe(2);
  });
});

describe("annotateRotation", () => {
  it("marks multi-item categories rotative with incremental indexes, sorted by id", () => {
    const items: ShoppingItem[] = [
      item({ id: 3, name: "lenteja", category: "proteinas" }),
      item({ id: 1, name: "pollo", category: "proteinas" }),
      item({ id: 2, name: "huevo", category: "proteinas" }),
      item({ id: 4, name: "arroz", category: "granos" }),
    ];
    const annotated = annotateRotation(items);
    const prot = annotated
      .filter((i) => i.category === "proteinas")
      .sort((a, b) => a.rotationIndex - b.rotationIndex);
    expect(prot.every((i) => i.isRotative)).toBe(true);
    expect(prot.map((i) => i.name)).toEqual(["pollo", "huevo", "lenteja"]);
    expect(prot.map((i) => i.rotationIndex)).toEqual([0, 1, 2]);

    const grain = annotated.find((i) => i.category === "granos");
    expect(grain?.isRotative).toBe(false);
  });
});

describe("visibleItems — 3 rotative items across 3 weeks", () => {
  const items: ShoppingItem[] = [
    item({ id: 1, name: "A", category: "proteinas" }),
    item({ id: 2, name: "B", category: "proteinas" }),
    item({ id: 3, name: "C", category: "proteinas" }),
    item({ id: 4, name: "base", category: "granos" }),
  ];
  const annotated = annotateRotation(items);

  it("rotates the group weekly and always shows base items", () => {
    expect(
      visibleItems(annotated, 0)
        .map((i) => i.name)
        .sort(),
    ).toEqual(["A", "base"]);
    expect(
      visibleItems(annotated, 1)
        .map((i) => i.name)
        .sort(),
    ).toEqual(["B", "base"]);
    expect(
      visibleItems(annotated, 2)
        .map((i) => i.name)
        .sort(),
    ).toEqual(["C", "base"]);
    expect(
      visibleItems(annotated, 3)
        .map((i) => i.name)
        .sort(),
    ).toEqual(["A", "base"]);
  });
});
