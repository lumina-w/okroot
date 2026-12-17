import { describe, expect, it } from "vitest";
import { shouldShowBottomNav } from "@/shared/layout/bottomNavVisibility";

describe("shouldShowBottomNav", () => {
  it.each([
    "/scanner",
    "/scanner/",
    "/diary",
    "/recipes",
    "/insights",
    "/market",
    "/upgrade",
    "/payments/success",
  ])("shows the nav on Level-1 tab %s when signed in", (path) => {
    expect(shouldShowBottomNav(path, true)).toBe(true);
  });

  it.each([
    "/",
    "/profile",
    "/profile/",
    "/scanner/history",
    "/scanner/history/42",
    "/recipes/7",
    "/recipes/shopping-list",
    "/shopping-list",
    "/shopping-list/upload",
    "/payments/error",
    "/terms",
    "/privacy",
    "/login",
    "/register",
    "/reset-password",
    "/confirm-email",
    "/onboarding",
    "/unknown-route",
  ])("hides the nav on %s", (path) => {
    expect(shouldShowBottomNav(path, true)).toBe(false);
  });

  it("hides the nav when signed out", () => {
    expect(shouldShowBottomNav("/diary", false)).toBe(false);
    expect(shouldShowBottomNav("/scanner", false)).toBe(false);
  });
});
