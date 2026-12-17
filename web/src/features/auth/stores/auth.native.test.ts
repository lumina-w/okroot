import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AuthResponse } from "@/features/auth/types/auth";

const STORAGE_KEY = "root.auth";
const vault = new Map<string, string>();

vi.mock("@/shared/lib/platform", () => ({
  isNativeApp: () => true,
  appPlatform: () => "ios",
  purchasesEnabled: () => false,
}));
vi.mock("@/shared/lib/secureStorage", () => ({
  secureStorage: {
    get: async (key: string) => vault.get(key) ?? null,
    set: async (key: string, value: string) => {
      vault.set(key, value);
    },
    remove: async (key: string) => {
      vault.delete(key);
    },
  },
}));

const session: AuthResponse = {
  access: "access.jwt.token",
  refresh: "refresh.jwt.token",
  user: {
    id: "u_1",
    email: "ana@test.com",
    name: "Ana",
    conditions: [],
    dietary_restrictions: [],
    tdee_override: null,
  },
};

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("useAuthStore in the native app", () => {
  beforeEach(async () => {
    // The test setup already loaded the store with the real platform module;
    // reload it so it picks up the native mocks above.
    vi.resetModules();
    vault.clear();
    localStorage.clear();
    const { useAuthStore } = await import("@/features/auth/stores/auth");
    useAuthStore.getState().clearAuth();
    await flush();
  });

  it("persists the session to secure storage, never to localStorage", async () => {
    const { useAuthStore } = await import("@/features/auth/stores/auth");
    useAuthStore.getState().setSession(session);
    await flush();

    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
    expect(JSON.parse(vault.get(STORAGE_KEY) as string)).toMatchObject({
      access: session.access,
      refresh: session.refresh,
    });
  });

  it("clears secure storage on sign out, after pending writes", async () => {
    const { useAuthStore } = await import("@/features/auth/stores/auth");
    useAuthStore.getState().setSession(session);
    useAuthStore.getState().signOut();
    await flush();

    expect(vault.has(STORAGE_KEY)).toBe(false);
  });

  it("hydrateAuth restores the session from secure storage", async () => {
    vault.set(
      STORAGE_KEY,
      JSON.stringify({
        access: session.access,
        refresh: session.refresh,
        user: session.user,
      }),
    );
    const { useAuthStore, hydrateAuth } = await import("@/features/auth/stores/auth");

    await hydrateAuth();

    const state = useAuthStore.getState();
    expect(state.status).toBe("authenticated");
    expect(state.access).toBe(session.access);
    expect(state.user?.id).toBe("u_1");
  });

  it("hydrateAuth ignores a corrupt stored session", async () => {
    vault.set(STORAGE_KEY, "{not json");
    const { useAuthStore, hydrateAuth } = await import("@/features/auth/stores/auth");

    await hydrateAuth();

    expect(useAuthStore.getState().status).toBe("unauthenticated");
  });
});
