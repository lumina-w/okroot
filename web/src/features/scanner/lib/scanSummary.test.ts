import { describe, expect, it } from "vitest";

import { scanSummary } from "@/features/scanner/lib/scanSummary";

describe("scanSummary", () => {
  it.each([
    ["blurry", /borrosa/],
    ["low_resolution", /resolución/],
    ["poor_lighting", /poca luz/],
    ["glare", /reflejos/],
    ["cropped_text", /Encuadra/],
    ["no_ingredients_list", /No se ve la lista/],
  ] as const)("gives the tip for %s", (unreadableReason, tip) => {
    expect(
      scanSummary({ verdict: "unknown", analysisText: "x", unreadableReason }),
    ).toMatch(tip);
  });

  it("keeps the analysis text when there is no reason", () => {
    expect(scanSummary({ verdict: "unknown", analysisText: "Falló." })).toBe(
      "Falló.",
    );
    expect(
      scanSummary({
        verdict: "ok",
        analysisText: "Apto.",
        unreadableReason: "glare",
      }),
    ).toBe("Apto.");
  });

  it("falls back to generic advice when nothing is known", () => {
    expect(scanSummary({ verdict: "unknown", analysisText: "" })).toMatch(
      /No pudimos leer/,
    );
  });
});
