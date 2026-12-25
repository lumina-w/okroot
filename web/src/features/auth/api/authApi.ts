import { request, apiRoutes, unwrapData } from "@/shared/api";
import { mapUserProfileToUser } from "@/features/auth/mappers/userMapper";
import type {
  AccountDeletionResult,
  AddTriggerPayload,
  AuthResponse,
  ChangePasswordPayload,
  DeleteAccountPayload,
  LoginPayload,
  LogoutPayload,
  OnboardingPayload,
  PasswordResetConfirmPayload,
  EmailConfirmationPayload,
  AppleAuthPayload,
  GoogleAuthPayload,
  PasswordResetPayload,
  ProfileUpdatePayload,
  RefreshPayload,
  RefreshResponse,
  RegisterPayload,
  ResendConfirmationResult,
  SetPasswordPayload,
  User,
  UserProfile,
  UserTrigger,
} from "@/features/auth/types/auth";

/* ── Auth API ─────────────────────────────────────────────────── */

interface AuthEnvelope {
  access: string;
  refresh: string;
  user: UserProfile;
  account_reactivated?: boolean;
}

function mapAuthEnvelope(r: AuthEnvelope): AuthResponse {
  return {
    access: r.access,
    refresh: r.refresh,
    user: mapUserProfileToUser(r.user),
    accountReactivated: r.account_reactivated ?? false,
  };
}

export const authApi = {
  register(payload: RegisterPayload): Promise<AuthResponse> {
    return request<AuthEnvelope>(apiRoutes.auth.register, {
      method: "POST",
      body: payload,
      skipAuth: true,
    }).then(mapAuthEnvelope);
  },

  login(payload: LoginPayload): Promise<AuthResponse> {
    return request<AuthEnvelope>(apiRoutes.auth.login, {
      method: "POST",
      body: payload,
      skipAuth: true,
    }).then(mapAuthEnvelope);
  },

  google(payload: GoogleAuthPayload): Promise<AuthResponse> {
    return request<AuthEnvelope>(apiRoutes.auth.google, {
      method: "POST",
      body: payload,
      skipAuth: true,
    }).then(mapAuthEnvelope);
  },

  apple(payload: AppleAuthPayload): Promise<AuthResponse> {
    return request<AuthEnvelope>(apiRoutes.auth.apple, {
      method: "POST",
      body: payload,
      skipAuth: true,
    }).then(mapAuthEnvelope);
  },

  refresh(payload: RefreshPayload): Promise<RefreshResponse> {
    return request<RefreshResponse>(apiRoutes.auth.refresh, {
      method: "POST",
      body: payload,
      skipAuth: true,
      skipRefresh: true,
    });
  },

  logout(payload: LogoutPayload): Promise<void> {
    return request<void>(apiRoutes.auth.logout, {
      method: "POST",
      body: payload,
    });
  },

  passwordReset(payload: PasswordResetPayload): Promise<void> {
    return request<void>(apiRoutes.auth.passwordReset, {
      method: "POST",
      body: payload,
      skipAuth: true,
    });
  },

  passwordResetConfirm(payload: PasswordResetConfirmPayload): Promise<void> {
    return request<void>(apiRoutes.auth.passwordResetConfirm, {
      method: "POST",
      body: payload,
      skipAuth: true,
    });
  },

  confirmEmail(payload: EmailConfirmationPayload): Promise<void> {
    return request<void>(apiRoutes.auth.confirmEmail, {
      method: "POST",
      body: payload,
      skipAuth: true,
    });
  },

  /** POST /auth/resend-confirmation/: a new confirmation link for the session user. */
  resendConfirmation(): Promise<ResendConfirmationResult> {
    return request<unknown>(apiRoutes.auth.resendConfirmation, {
      method: "POST",
    }).then((r) => unwrapData<ResendConfirmationResult>(r));
  },

  /** GET /auth/me/ → canonical profile, mapped to the camelCase User shape. */
  me(): Promise<User> {
    return request<unknown>(apiRoutes.auth.me, { method: "GET" }).then((r) =>
      mapUserProfileToUser(unwrapData<UserProfile>(r)),
    );
  },

  /** PATCH /auth/profile/ — persist edits; backend recomputes TDEE. Re-fetch /me. */
  updateProfile(payload: ProfileUpdatePayload): Promise<User> {
    return request<unknown>(apiRoutes.auth.profile, {
      method: "PATCH",
      body: payload,
    }).then(() => authApi.me());
  },

  /** POST /auth/set-password/ — first password for a Google/Apple account. */
  setPassword(payload: SetPasswordPayload): Promise<User> {
    return request<unknown>(apiRoutes.auth.setPassword, {
      method: "POST",
      body: payload,
    }).then((r) => mapUserProfileToUser(unwrapData<UserProfile>(r)));
  },

  /** POST /auth/change-password/ — update password for an existing account. */
  changePassword(payload: ChangePasswordPayload): Promise<User> {
    return request<unknown>(apiRoutes.auth.changePassword, {
      method: "POST",
      body: payload,
    }).then((r) => mapUserProfileToUser(unwrapData<UserProfile>(r)));
  },

  /**
   * POST /auth/delete-account/ — schedules the deletion. The backend ends
   * every session, so callers clear local auth without calling logout.
   */
  deleteAccount(payload: DeleteAccountPayload): Promise<AccountDeletionResult> {
    return request<unknown>(apiRoutes.auth.deleteAccount, {
      method: "POST",
      body: payload,
    }).then((r) => {
      const data = unwrapData<{ deletion_scheduled_for: string }>(r);
      return { deletionScheduledFor: new Date(data.deletion_scheduled_for) };
    });
  },

  /** POST /auth/onboarding/ — persist initial setup; backend computes TDEE. */
  onboarding(payload: OnboardingPayload): Promise<User> {
    return request<unknown>(apiRoutes.auth.onboarding, {
      method: "POST",
      body: payload,
    }).then(() => authApi.me());
  },
};

/* ── Triggers API ─────────────────────────────────────────────── */

interface UserTriggerBackend {
  id: number;
  ingredient_name: string;
  condition: string;
  confirmed?: boolean;
  notes?: string | null;
}

function mapTrigger(b: UserTriggerBackend): UserTrigger {
  return {
    id: b.id,
    ingredientName: b.ingredient_name,
    condition: b.condition as UserTrigger["condition"],
  };
}

export const triggersApi = {
  list(): Promise<UserTrigger[]> {
    // Envelope-tolerant: accepts `[...]` or `{ data: [...] }`.
    return request<unknown>(apiRoutes.triggers.list, { method: "GET" }).then(
      (r) => {
        const arr = unwrapData<UserTriggerBackend[]>(r);
        return Array.isArray(arr) ? arr.map(mapTrigger) : [];
      },
    );
  },
  add(payload: AddTriggerPayload): Promise<UserTrigger> {
    // Envelope-tolerant: accepts the trigger raw or wrapped in `{ data }`.
    return request<unknown>(apiRoutes.triggers.add, {
      method: "POST",
      body: {
        ingredient_name: payload.ingredientName,
        condition: payload.condition,
        notes: payload.notes ?? "",
      },
    }).then((r) => mapTrigger(unwrapData<UserTriggerBackend>(r)));
  },
  remove(id: number): Promise<void> {
    return request<void>(apiRoutes.triggers.detail(id), { method: "DELETE" });
  },
};
