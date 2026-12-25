import type { User } from "@/shared/types";

export type { User };

/* ── Backend user profile (canonical shape from /auth/me/) ───── */

/**
 * Backend fit-goal codes. Source of truth for labels lives in
 * `lib/constants.ts` (FIT_GOAL_MAP). Kept as a string union for hints
 * but the wire value is whatever the backend serializer accepts.
 */
export type FitGoal = "none" | "reduce_fat" | "build_muscle" | "maintain";

export interface UserProfile {
  id: number;
  email: string;
  name: string;
  avatar_url?: string;
  is_celiaca: boolean;
  is_diabetica: boolean;
  is_lactosa: boolean;
  fit_goal: string;
  weight_kg: number | null;
  height_cm: number | null;
  birth_date?: string | null;
  age: number | null;
  activity_level: string;
  tdee_kcal: number | null;
  daily_calorie_target: number | null;
  /** Null without the data to compute it; absent in older payloads. */
  macro_targets?: { protein_g: number; carbs_g: number; fat_g: number } | null;
  is_pro: boolean;
  prefer_local_ingredients: boolean;
  onboarding_complete: boolean;
  date_joined: string;
  /** Free-plan monthly scan cap. Backend source of truth (see FREE_MONTHLY_SCAN_LIMIT). */
  free_monthly_scan_limit: number;
  /** False for Google/Apple accounts that have not created a password yet. */
  has_password?: boolean;
  /** Absent in older payloads. */
  is_email_verified?: boolean;
}

/* ── Tokens / auth responses ─────────────────────────────────── */

export interface AuthTokens {
  access: string;
  refresh: string;
}

export interface AuthResponse extends AuthTokens {
  user: User;
  /** True when this sign-in cancelled a pending account deletion. */
  accountReactivated?: boolean;
}

export interface LoginPayload {
  email: string;
  password: string;
}

export interface GoogleAuthPayload {
  credential: string;
}

/** Sign in with Apple (native iOS). Backend: POST /auth/apple/. */
export interface AppleAuthPayload {
  identity_token: string;
  /** Raw nonce whose SHA-256 was sent to Apple. */
  nonce: string;
  /** Only present on the first authorization. */
  name?: string;
  /** One-time code; the backend keeps a refresh token to revoke on deletion. */
  authorization_code?: string;
}

/** Body for POST /auth/set-password/ (first password of a social account). */
export interface SetPasswordPayload {
  password: string;
}

/** Body for POST /auth/change-password/. */
export interface ChangePasswordPayload {
  current_password: string;
  new_password: string;
}

/** Body for POST /auth/delete-account/. */
export interface DeleteAccountPayload {
  password: string;
}

export interface AccountDeletionResult {
  /** When the account and its data are permanently deleted. */
  deletionScheduledFor: Date;
}

export interface RegisterPayload {
  email: string;
  name: string;
  password: string;
}

/** Body for POST /auth/onboarding/ — backend persists + computes TDEE. */
export interface OnboardingPayload {
  is_celiaca: boolean;
  is_diabetica: boolean;
  is_lactosa: boolean;
  fit_goal: string;
  age: number;
  weight_kg: number;
  height_cm: number;
  activity_level: string;
}

/** Body for PATCH /auth/profile/ — all fields optional (partial update). */
export interface ProfileUpdatePayload {
  name?: string;
  email?: string;
  avatar_url?: string;
  is_celiaca?: boolean;
  is_diabetica?: boolean;
  is_lactosa?: boolean;
  fit_goal?: string;
  birth_date?: string | null;
  age?: number | null;
  weight_kg?: number | null;
  height_cm?: number | null;
  activity_level?: string;
  prefer_local_ingredients?: boolean;
}

export interface RegisterResponse extends AuthTokens {
  user: UserProfile;
}

export interface RefreshPayload {
  refresh: string;
}

export interface RefreshResponse {
  access: string;
  /** SimpleJWT rotates refresh tokens when ROTATE_REFRESH_TOKENS=True. */
  refresh?: string;
}

export interface LogoutPayload {
  refresh: string;
}

export interface PasswordResetPayload {
  email: string;
}

export interface PasswordResetConfirmPayload {
  uid: string;
  token: string;
  new_password: string;
}

export interface EmailConfirmationPayload {
  uid: string;
  token: string;
}

/** Result of POST /auth/resend-confirmation/. */
export interface ResendConfirmationResult {
  /** False when the email was already verified, so nothing was sent. */
  sent: boolean;
}

/* ── Persisted auth ──────────────────────────────────────────── */

export interface PersistedAuth {
  access: string;
  refresh: string;
  user: User;
}

/* ── Triggers ────────────────────────────────────────────────── */

export type TriggerCondition = "celiac" | "lactose" | "diabetes" | "custom";

export interface UserTrigger {
  id: number;
  ingredientName: string;
  condition: TriggerCondition;
}

export interface AddTriggerPayload {
  ingredientName: string;
  condition: TriggerCondition;
  notes?: string;
}
