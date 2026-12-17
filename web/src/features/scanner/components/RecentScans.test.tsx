import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

import { RecentScans } from "@/features/scanner/components/RecentScans";
import { formatRecentDate } from "@/features/scanner/lib/formatRecentDate";
import type { ScanResultDomain } from "@/features/scanner/types/scanner";

function makeScan(overrides: Partial<ScanResultDomain> = {}): ScanResultDomain {
  return {
    id: 1,
    verdict: "ok",
    riskLevel: "safe",
    analysisText: "",
    triggeredConditions: [],
    productName: "Galletas de arroz",
    createdAt: "2026-09-30T08:12:00",
    ...overrides,
  };
}

describe("formatRecentDate", () => {
  const now = new Date("2026-09-30T12:00:00");

  it("labels today and yesterday", () => {
    expect(formatRecentDate("2026-09-30T08:12:00", now)).toBe("Hoy · 8:12");
    expect(formatRecentDate("2026-09-29T18:40:00", now)).toBe("Ayer · 18:40");
  });

  it("returns an empty string for missing or invalid dates", () => {
    expect(formatRecentDate(undefined, now)).toBe("");
    expect(formatRecentDate("nope", now)).toBe("");
  });
});

describe("RecentScans", () => {
  it("renders nothing without scans", () => {
    const { container } = render(
      <MemoryRouter>
        <RecentScans scans={[]} />
      </MemoryRouter>,
    );
    expect(container.firstChild).toBeNull();
  });

  it("renders a linked row per scan with its verdict pill", () => {
    render(
      <MemoryRouter>
        <RecentScans
          scans={[
            makeScan(),
            makeScan({ id: 2, verdict: "no", productName: "Pan" }),
          ]}
        />
      </MemoryRouter>,
    );
    expect(screen.getByText("Escaneos recientes")).toBeDefined();
    expect(screen.getByText("Galletas de arroz").closest("a")).toHaveAttribute(
      "href",
      "/scanner/history/1",
    );
    expect(screen.getByText("Apto")).toBeDefined();
    expect(screen.getByText("No apto")).toBeDefined();
  });
});
