import { describe, expect, it } from "vitest";

import { mapScanEntry, mapScanEntryToScanResult } from "@/features/scanner/mappers/scannerMapper";
import type { ScanEntry } from "@/features/scanner/types/scanner";

function makeEntry(overrides: Partial<ScanEntry> = {}): ScanEntry {
  return {
    id: 7,
    verdict: "no",
    risk_level: "contains",
    analysis_text: "Contiene gluten.",
    triggered_conditions: ["celiac"],
    product_name: "Galletas de arroz",
    brand: "Marca X",
    cross_contamination_warning: true,
    hidden_ingredients: ["trazas de soja"],
    suggested_complements: ["arroz integral"],
    tokens_used: 120,
    created_at: "2026-05-24T14:03:11Z",
    thumbnail_url: "https://cdn.example.com/thumb.jpg",
    ...overrides,
  };
}

describe("mapScanEntry", () => {
  it("translates every snake_case field to its camelCase counterpart", () => {
    const domain = mapScanEntry(makeEntry());

    expect(domain).toEqual({
      id: 7,
      verdict: "no",
      riskLevel: "contains",
      analysisText: "Contiene gluten.",
      triggeredConditions: ["celiac"],
      productName: "Galletas de arroz",
      brand: "Marca X",
      unreadableReason: null,
      crossContaminationWarning: true,
      hiddenIngredients: ["trazas de soja"],
      suggestedComplements: ["arroz integral"],
      macros: undefined,
      tokensUsed: 120,
      scannedAt: undefined,
      createdAt: "2026-05-24T14:03:11Z",
      imageUrl: null,
      thumbnailUrl: "https://cdn.example.com/thumb.jpg",
    });
  });

  it("resolves macros when calories/protein/carbs/fat are all present", () => {
    const domain = mapScanEntry(
      makeEntry({
        macros: {
          calories: 120,
          protein_g: 3,
          carbs_g: 20,
          fat_g: 2,
          fiber_g: 1,
        },
      }),
    );

    expect(domain.macros).toEqual({
      kcal: 120,
      protein: 3,
      carbs: 20,
      fat: 2,
    });
  });

  it("drops macros when any required field is missing (fiber_g has no home in Macros)", () => {
    const domain = mapScanEntry(
      makeEntry({
        macros: { calories: 120, protein_g: null, carbs_g: 20, fat_g: 2 },
      }),
    );

    expect(domain.macros).toBeUndefined();
  });

  it("falls back product_name/brand/image fields to null when absent", () => {
    const domain = mapScanEntry(
      makeEntry({ product_name: undefined, brand: undefined }),
    );

    expect(domain.productName).toBeNull();
    expect(domain.brand).toBeNull();
  });
});

describe("mapScanEntryToScanResult", () => {
  it("bridges the domain shape into the legacy ScanResult contract used by the shared store", () => {
    const result = mapScanEntryToScanResult(
      makeEntry({
        macros: { calories: 120, protein_g: 3, carbs_g: 20, fat_g: 2 },
      }),
    );

    expect(result).toEqual({
      id: 7,
      verdict: "no",
      analysis_text: "Contiene gluten.",
      thumbnail_url: "https://cdn.example.com/thumb.jpg",
      risk_level: "contains",
      cross_contamination_warning: true,
      triggered_conditions: ["celiac"],
      hidden_ingredients: ["trazas de soja"],
      tokens_used: 120,
      created_at: "2026-05-24T14:03:11Z",
      name: "Galletas de arroz",
      macros: { kcal: 120, protein: 3, carbs: 20, fat: 2 },
    });
  });

  it("coerces a string id to number for the store contract", () => {
    const result = mapScanEntryToScanResult(makeEntry({ id: "42" }));
    expect(result.id).toBe(42);
  });

  it("falls back created_at to scanned_at, then to now, when both are missing", () => {
    const result = mapScanEntryToScanResult(
      makeEntry({ created_at: undefined, scanned_at: "2026-01-01T00:00:00Z" }),
    );
    expect(result.created_at).toBe("2026-01-01T00:00:00Z");

    const withoutEither = mapScanEntryToScanResult(
      makeEntry({ created_at: undefined, scanned_at: undefined }),
    );
    expect(typeof withoutEither.created_at).toBe("string");
    expect(withoutEither.created_at.length).toBeGreaterThan(0);
  });
});
