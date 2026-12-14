import { describe, expect, it, beforeEach } from "vitest";
import { useAuthStore } from "@/features/auth/stores/auth";
import type { AuthResponse } from "@/features/auth/types/auth";

const STORAGE_KEY = "root.auth";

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

describe("useAuthStore", () => {
  beforeEach(() => {
    localStorage.clear();
    useAuthStore.getState().clearAuth();
  });

  it("sets session and persists to localStorage", () => {
    useAuthStore.getState().setSession(session);

    const state = useAuthStore.getState();
    expect(state.access).toBe(session.access);
    expect(state.refresh).toBe(session.refresh);
    expect(state.user).toEqual(session.user);
    expect(state.status).toBe("authenticated");

    const raw = localStorage.getItem(STORAGE_KEY);
    expect(raw).not.toBeNull();
    expect(JSON.parse(raw as string)).toMatchObject({
      access: session.access,
      refresh: session.refresh,
      user: { id: "u_1" },
    });
  });

  it("clearAuth wipes state and storage", () => {
    useAuthStore.getState().setSession(session);
    useAuthStore.getState().clearAuth();

    const state = useAuthStore.getState();
    expect(state.access).toBeNull();
    expect(state.refresh).toBeNull();
    expect(state.user).toBeNull();
    expect(state.status).toBe("unauthenticated");
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
  });

  it("setTokens updates both access + refresh and rewrites storage", () => {
    useAuthStore.getState().setSession(session);
    useAuthStore.getState().setTokens("new.access", "new.refresh");

    const state = useAuthStore.getState();
    expect(state.access).toBe("new.access");
    expect(state.refresh).toBe("new.refresh");

    const persisted = JSON.parse(localStorage.getItem(STORAGE_KEY) as string);
    expect(persisted.access).toBe("new.access");
    expect(persisted.refresh).toBe("new.refresh");
  });

  it("setAccessToken updates only the access token and rewrites storage", () => {
    useAuthStore.getState().setSession(session);
    useAuthStore.getState().setAccessToken("new.access.token");

    const state = useAuthStore.getState();
    expect(state.access).toBe("new.access.token");
    expect(state.refresh).toBe(session.refresh);

    const persisted = JSON.parse(localStorage.getItem(STORAGE_KEY) as string);
    expect(persisted.access).toBe("new.access.token");
    expect(persisted.refresh).toBe(session.refresh);
  });

  it("hydrate restores state from localStorage", () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        access: session.access,
        refresh: session.refresh,
        user: session.user,
      }),
    );

    useAuthStore.getState().hydrate();

    const state = useAuthStore.getState();
    expect(state.access).toBe(session.access);
    expect(state.user?.email).toBe("ana@test.com");
    expect(state.status).toBe("authenticated");
  });

  it("hydrate ignores malformed localStorage payloads", () => {
    localStorage.setItem(STORAGE_KEY, "{not json");
    useAuthStore.getState().hydrate();
    expect(useAuthStore.getState().access).toBeNull();
  });

  it("updateUser patches user without touching tokens", () => {
    useAuthStore.getState().setSession(session);
    useAuthStore.getState().updateUser({ name: "Anita" });

    const state = useAuthStore.getState();
    expect(state.user?.name).toBe("Anita");
    expect(state.access).toBe(session.access);
  });

  it("setUserFromOnboarding maps condition slugs to display labels", () => {
    useAuthStore.getState().setSession(session);
    useAuthStore.getState().setUserFromOnboarding({
      conditions: ["celiaca", "lactosa"],
      goal: "mantener",
      age: 30,
      weight: 60,
      height: 165,
      activityLevel: "leve",
    });

    const state = useAuthStore.getState();
    expect(state.user?.conditions).toEqual(["Celíaca", "Sin lactosa"]);
    expect(state.user?.dietary_restrictions).toEqual(["celiaca", "lactosa"]);
    expect(state.user?.age).toBe(30);
  });
});
