import { create } from "zustand";
import type { Condition, OnboardingData } from "@/shared/types";
import type {
  AuthResponse,
  PersistedAuth,
  User,
} from "@/features/auth/types/auth";
import { isNativeApp } from "@/shared/lib/platform";
import { secureStorage } from "@/shared/lib/secureStorage";

const CONDITION_LABELS: Record<Condition, string> = {
  celiaca: "Celíaca",
  diabetica: "Diabética T2",
  lactosa: "Sin lactosa",
};

const STORAGE_KEY: string =
  import.meta.env.VITE_AUTH_STORAGE_KEY || "root.auth";

export type AuthStatus =
  | "idle"
  | "loading"
  | "authenticated"
  | "unauthenticated";

interface AuthState {
  user: User | null;
  access: string | null;
  refresh: string | null;
  status: AuthStatus;
}

interface AuthActions {
  /** Persist a fresh login/register response. */
  setSession: (res: AuthResponse) => void;
  /** Replace only the access token (after refresh). */
  setAccessToken: (token: string) => void;
  /** Replace both tokens (after refresh when backend rotates the refresh token). */
  setTokens: (access: string, refresh: string) => void;
  /** Replace the in-memory user (e.g. after /auth/me). */
  setUser: (user: User) => void;
  /** Wipe all auth state + storage. */
  clearAuth: () => void;
  /** Alias of clearAuth, preserved for existing callers. */
  signOut: () => void;
  /** Hydrate from localStorage on app boot (web; native uses hydrateAuth). */
  hydrate: () => void;
  /** Merge onboarding fields into the current user. */
  setUserFromOnboarding: (data: OnboardingData) => void;
  /** Local-only patch of the current user (NOT persisted to backend). */
  updateUser: (patch: Partial<Omit<User, "id" | "email">>) => void;
}

type Store = AuthState & AuthActions;

function parsePersisted(raw: string | null): PersistedAuth | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as PersistedAuth;
    if (!parsed.access || !parsed.refresh || !parsed.user) return null;
    return parsed;
  } catch {
    return null;
  }
}

function readPersisted(): PersistedAuth | null {
  // Native sessions live in the Keychain/Keystore, read async by hydrateAuth.
  if (isNativeApp() || typeof localStorage === "undefined") return null;
  return parsePersisted(localStorage.getItem(STORAGE_KEY));
}

// Native writes are async; chain them so a later write (or a clear) can never
// land before an earlier one.
let nativeWriteQueue: Promise<void> = Promise.resolve();

function writePersisted(data: PersistedAuth | null): void {
  if (isNativeApp()) {
    nativeWriteQueue = nativeWriteQueue.then(() =>
      data === null
        ? secureStorage.remove(STORAGE_KEY)
        : secureStorage.set(STORAGE_KEY, JSON.stringify(data)),
    );
    return;
  }
  if (typeof localStorage === "undefined") return;
  if (data === null) {
    localStorage.removeItem(STORAGE_KEY);
    return;
  }
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
}

const initial: AuthState = {
  user: null,
  access: null,
  refresh: null,
  status: "unauthenticated",
};

export const useAuthStore = create<Store>((set, get) => ({
  ...initial,

  setSession: (res) => {
    writePersisted({
      access: res.access,
      refresh: res.refresh,
      user: res.user,
    });
    set({
      access: res.access,
      refresh: res.refresh,
      user: res.user,
      status: "authenticated",
    });
  },

  setAccessToken: (token) => {
    const { refresh, user } = get();
    if (refresh && user) {
      writePersisted({ access: token, refresh, user });
    }
    set({ access: token });
  },

  setTokens: (access, refresh) => {
    const { user } = get();
    if (user) {
      writePersisted({ access, refresh, user });
    }
    set({ access, refresh });
  },

  setUser: (user) => {
    const { access, refresh } = get();
    if (access && refresh) {
      writePersisted({ access, refresh, user });
    }
    set({ user, status: "authenticated" });
  },

  clearAuth: () => {
    writePersisted(null);
    set({ ...initial });
  },

  signOut: () => {
    writePersisted(null);
    set({ ...initial });
  },

  hydrate: () => {
    const persisted = readPersisted();
    if (persisted) {
      set({
        access: persisted.access,
        refresh: persisted.refresh,
        user: persisted.user,
        status: "authenticated",
      });
    }
  },

  setUserFromOnboarding: (data) => {
    const current = get().user;
    if (!current) return;
    const next: User = {
      ...current,
      conditions: data.conditions.map((c) => CONDITION_LABELS[c]),
      dietary_restrictions: data.conditions,
      age: data.age,
      weight: data.weight,
      height: data.height,
      activityLevel: data.activityLevel,
      goal: data.goal,
    };
    const { access, refresh } = get();
    if (access && refresh) {
      writePersisted({ access, refresh, user: next });
    }
    set({ user: next });
  },

  updateUser: (patch) => {
    const current = get().user;
    if (!current) return;
    const next: User = { ...current, ...patch };
    const { access, refresh } = get();
    if (access && refresh) {
      writePersisted({ access, refresh, user: next });
    }
    set({ user: next });
  },
}));

/**
 * Restore the persisted session before the first render. On the web this is
 * the same synchronous localStorage read done eagerly below; in the native
 * app the session lives in secure storage, which is only readable async, so
 * `main.tsx` awaits this before mounting the router.
 */
export async function hydrateAuth(): Promise<void> {
  if (!isNativeApp()) {
    useAuthStore.getState().hydrate();
    return;
  }
  const persisted = parsePersisted(await secureStorage.get(STORAGE_KEY));
  // A login that finished while the read was in flight wins.
  if (persisted && useAuthStore.getState().status !== "authenticated") {
    useAuthStore.setState({
      access: persisted.access,
      refresh: persisted.refresh,
      user: persisted.user,
      status: "authenticated",
    });
  }
}

/* Eager hydration on module load (browser only; a no-op in the native app) */
if (typeof window !== "undefined") {
  useAuthStore.getState().hydrate();
}
