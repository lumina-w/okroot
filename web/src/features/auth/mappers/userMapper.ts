import type { Condition } from "@/shared/types";
import type { User, UserProfile } from "@/features/auth/types/auth";

/* ── Backend ↔ frontend value mappings ───────────────────────── */

export function conditionsFromUser(
  u: Pick<User, "isCeliaca" | "isDiabetica" | "isLactosa">,
): Condition[] {
  const out: Condition[] = [];
  if (u.isCeliaca) out.push("celiaca");
  if (u.isDiabetica) out.push("diabetica");
  if (u.isLactosa) out.push("lactosa");
  return out;
}

const CONDITION_LABELS: Record<Condition, string> = {
  celiaca: "Celíaca",
  diabetica: "Diabética T2",
  lactosa: "Sin lactosa",
};

export function conditionLabels(
  u: Pick<User, "isCeliaca" | "isDiabetica" | "isLactosa">,
): string[] {
  return conditionsFromUser(u).map((c) => CONDITION_LABELS[c]);
}

/* ── UserProfile → User mapping ──────────────────────────────── */

function toDate(value: Date | string): Date {
  if (value instanceof Date) return value;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? new Date(0) : d;
}

export function mapUserProfileToUser(
  profile: UserProfile,
): User & { dateJoined: Date } {
  return {
    id: profile.id,
    email: profile.email,
    name: profile.name,
    avatarUrl: profile.avatar_url ?? "",
    isCeliaca: profile.is_celiaca,
    isDiabetica: profile.is_diabetica,
    isLactosa: profile.is_lactosa,
    fitGoal: profile.fit_goal,
    weightKg: profile.weight_kg,
    heightCm: profile.height_cm,
    birthDate: profile.birth_date ?? null,
    age: profile.age,
    activityLevel: profile.activity_level,
    tdeeKcal: profile.tdee_kcal,
    dailyCalorieTarget: profile.daily_calorie_target,
    macroTargets: profile.macro_targets
      ? {
          proteinG: profile.macro_targets.protein_g,
          carbsG: profile.macro_targets.carbs_g,
          fatG: profile.macro_targets.fat_g,
        }
      : null,
    isPro: profile.is_pro,
    preferLocalIngredients: profile.prefer_local_ingredients,
    onboardingComplete: profile.onboarding_complete,
    dateJoined: toDate(profile.date_joined),
    freeMonthlyScanLimit: profile.free_monthly_scan_limit,
    // Older payloads omit it; never lock a user out on a missing field.
    hasPassword: profile.has_password ?? true,
    // Same reason: never nag about an email whose state is unknown.
    isEmailVerified: profile.is_email_verified ?? true,
  };
}
