import { describe, it, expect } from "vitest";

import { parseShoppingCsv } from "@/features/shopping/lib/shoppingCsv";

const HEADER = "name, quantity, unit, category";

describe("parseShoppingCsv", () => {
  it("parses a valid CSV with quoted fields + normalizes accented categories", () => {
    const csv = `${HEADER}\n"arroz blanco", 2, kg, granos\n"huevo", 12, unidad, proteínas`;
    const { rows, errors } = parseShoppingCsv(csv);
    expect(errors).toEqual([]);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toEqual({
      name: "arroz blanco",
      quantity: 2,
      unit: "kg",
      category: "granos",
    });
    expect(rows[1].category).toBe("proteinas");
  });

  it("flags an empty file", () => {
    expect(parseShoppingCsv("").errors[0]).toMatch(/vac/i);
    expect(parseShoppingCsv("   \n  ").errors[0]).toMatch(/vac/i);
  });

  it("flags an invalid header", () => {
    const { rows, errors } = parseShoppingCsv("foo,bar,baz,qux\na,1,kg,granos");
    expect(rows).toHaveLength(0);
    expect(errors[0]).toMatch(/encabezado/i);
  });

  it("flags a header with no data rows", () => {
    expect(parseShoppingCsv(HEADER).errors[0]).toMatch(/no tiene filas/i);
  });

  it("rejects non-numeric and non-positive quantities", () => {
    const csv = `${HEADER}\n"x", abc, kg, granos\n"y", -1, kg, granos\n"z", 0, kg, granos`;
    const { rows, errors } = parseShoppingCsv(csv);
    expect(rows).toHaveLength(0);
    expect(errors).toHaveLength(3);
    expect(errors.every((e) => /cantidad inválida/i.test(e))).toBe(true);
  });

  it("rejects unknown categories", () => {
    const { rows, errors } = parseShoppingCsv(
      `${HEADER}\n"x", 1, kg, vehiculos`,
    );
    expect(rows).toHaveLength(0);
    expect(errors[0]).toMatch(/categoría inválida/i);
  });

  it("detects duplicates case/accent-insensitively, keeping the first", () => {
    const csv = `${HEADER}\n"Café", 1, kg, bebidas\n"cafe", 2, kg, bebidas`;
    const { rows, errors } = parseShoppingCsv(csv);
    expect(rows).toHaveLength(1);
    expect(rows[0].name).toBe("Café");
    expect(errors[0]).toMatch(/duplicado/i);
  });

  it("keeps valid rows even when other rows are invalid", () => {
    const csv = `${HEADER}\n"ok", 1, kg, granos\n"bad", x, kg, granos`;
    const { rows, errors } = parseShoppingCsv(csv);
    expect(rows).toHaveLength(1);
    expect(rows[0].name).toBe("ok");
    expect(errors).toHaveLength(1);
  });
});
