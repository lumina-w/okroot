import { describe, expect, it } from "vitest";

import {
  conditionLabels,
  conditionsFromUser,
  mapUserProfileToUser,
} from "@/features/auth/mappers/userMapper";
import type { UserProfile } from "@/features/auth/types/auth";

const sample: UserProfile = {
  id: 7,
  email: "x@y.com",
  name: "X",
  is_celiaca: true,
  is_diabetica: false,
  is_lactosa: true,
  fit_goal: "lose",
  weight_kg: 65,
  height_cm: 170,
  age: 30,
  activity_level: "moderate",
  tdee_kcal: 2100,
  daily_calorie_target: 1800,
  macro_targets: { protein_g: 104, carbs_g: 225, fat_g: 54 },
  is_pro: false,
  prefer_local_ingredients: true,
  onboarding_complete: true,
  date_joined: "2026-01-15T10:00:00Z",
  free_monthly_scan_limit: 30,
};

describe("mapUserProfileToUser", () => {
  it("maps snake_case → camelCase", () => {
    const u = mapUserProfileToUser(sample);
    expect(u.id).toBe(7);
    expect(u.isCeliaca).toBe(true);
    expect(u.isDiabetica).toBe(false);
    expect(u.isLactosa).toBe(true);
    expect(u.weightKg).toBe(65);
    expect(u.heightCm).toBe(170);
    expect(u.fitGoal).toBe("lose");
    expect(u.activityLevel).toBe("moderate");
    expect(u.tdeeKcal).toBe(2100);
    expect(u.dailyCalorieTarget).toBe(1800);
    expect(u.macroTargets).toEqual({ proteinG: 104, carbsG: 225, fatG: 54 });
    expect(u.preferLocalIngredients).toBe(true);
    expect(u.onboardingComplete).toBe(true);
    expect(u.freeMonthlyScanLimit).toBe(30);
  });

  it("preserves nulls", () => {
    const u = mapUserProfileToUser({
      ...sample,
      weight_kg: null,
      height_cm: null,
      age: null,
      tdee_kcal: null,
      daily_calorie_target: null,
      macro_targets: null,
    });
    expect(u.weightKg).toBeNull();
    expect(u.heightCm).toBeNull();
    expect(u.age).toBeNull();
    expect(u.tdeeKcal).toBeNull();
    expect(u.dailyCalorieTarget).toBeNull();
    expect(u.macroTargets).toBeNull();
  });

  it("maps macro targets missing from older payloads to null", () => {
    const u = mapUserProfileToUser({ ...sample, macro_targets: undefined });
    expect(u.macroTargets).toBeNull();
  });

  it("treats a missing is_email_verified as verified", () => {
    expect(mapUserProfileToUser(sample).isEmailVerified).toBe(true);
    expect(
      mapUserProfileToUser({ ...sample, is_email_verified: false })
        .isEmailVerified,
    ).toBe(false);
  });

  it("parses date_joined into Date", () => {
    const u = mapUserProfileToUser(sample);
    expect(u.dateJoined).toBeInstanceOf(Date);
    expect(u.dateJoined.toISOString()).toBe("2026-01-15T10:00:00.000Z");
  });

  it("handles bad date string", () => {
    const u = mapUserProfileToUser({ ...sample, date_joined: "not-a-date" });
    expect(u.dateJoined.getTime()).toBe(0);
  });
});

describe("condition helpers", () => {
  it("conditionsFromUser extracts slugs from booleans", () => {
    const u = mapUserProfileToUser(sample);
    expect(conditionsFromUser(u)).toEqual(["celiaca", "lactosa"]);
  });

  it("conditionLabels maps to display labels", () => {
    const u = mapUserProfileToUser(sample);
    expect(conditionLabels(u)).toEqual(["Celíaca", "Sin lactosa"]);
  });
});
