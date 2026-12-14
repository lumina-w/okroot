import { describe, expect, it, beforeEach } from "vitest";
import { renderHook } from "@testing-library/react";

import { useRecentScans } from "@/shared/hooks/useRecentScans";
import { useScannerStore } from "@/features/scanner/stores/scanner";

describe("useRecentScans", () => {
  beforeEach(() => {
    useScannerStore.setState({ currentResult: null, history: [] });
  });

  it("returns an empty array when the scanner store has no history", () => {
    const { result } = renderHook(() => useRecentScans());
    expect(result.current).toEqual([]);
  });

  it("returns real scans once the store has been populated (e.g. after a successful analyze)", () => {
    useScannerStore.getState().setResult({
      id: 1,
      verdict: "no",
      analysis_text: "Contiene gluten.",
      risk_level: "contains",
      triggered_conditions: ["celiac"],
      created_at: "2026-05-24T14:03:11Z",
    });

    const { result } = renderHook(() => useRecentScans());

    expect(result.current).toHaveLength(1);
    expect(result.current[0].id).toBe(1);
    expect(result.current[0].verdict).toBe("no");
  });
});
