import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { googleWebClientId } from "@/shared/lib/runtimeConfig";

describe("googleWebClientId", () => {
  beforeEach(() => {
    vi.stubEnv("VITE_GOOGLE_CLIENT_ID", "build-id");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    delete window.__OKROOT_CONFIG__;
  });

  it("prefers the value the container serves", () => {
    window.__OKROOT_CONFIG__ = { googleClientId: "runtime-id" };
    expect(googleWebClientId()).toBe("runtime-id");
  });

  it("falls back to the build-time value", () => {
    expect(googleWebClientId()).toBe("build-id");
    window.__OKROOT_CONFIG__ = { googleClientId: "" };
    expect(googleWebClientId()).toBe("build-id");
  });

  it("is undefined when neither is set", () => {
    vi.stubEnv("VITE_GOOGLE_CLIENT_ID", "");
    expect(googleWebClientId()).toBeUndefined();
  });
});
