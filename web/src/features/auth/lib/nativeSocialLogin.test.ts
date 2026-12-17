import { describe, expect, it, vi, beforeEach } from "vitest";

const login = vi.fn();
vi.mock("@capgo/capacitor-social-login", () => ({
  SocialLogin: {
    initialize: vi.fn(async () => undefined),
    login: (...args: unknown[]) => login(...args),
  },
}));
vi.mock("@/shared/lib/platform", () => ({ appPlatform: () => "ios" }));

async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(value),
  );
  return Array.from(new Uint8Array(digest), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
}

describe("nativeSocialLogin", () => {
  beforeEach(() => login.mockReset());

  it("sends Apple the SHA-256 of the nonce and returns the raw nonce", async () => {
    login.mockResolvedValue({
      provider: "apple",
      result: {
        idToken: "apple.id.token",
        accessToken: { token: "apple-auth-code" },
        profile: { givenName: "Ana", familyName: "Ruiz" },
      },
    });
    const { nativeAppleCredential } = await import("@/features/auth/lib/nativeSocialLogin");

    const credential = await nativeAppleCredential();

    expect(credential.identityToken).toBe("apple.id.token");
    expect(credential.name).toBe("Ana Ruiz");
    expect(credential.authorizationCode).toBe("apple-auth-code");
    expect(credential.nonce).toMatch(/^[0-9a-f]{64}$/);
    const sentNonce = login.mock.calls[0][0].options.nonce;
    expect(sentNonce).toBe(await sha256Hex(credential.nonce));
  });

  it("returns the Google ID token", async () => {
    login.mockResolvedValue({
      provider: "google",
      result: { idToken: "google.id.token" },
    });
    const { nativeGoogleIdToken } = await import("@/features/auth/lib/nativeSocialLogin");

    await expect(nativeGoogleIdToken()).resolves.toBe("google.id.token");
  });

  it("maps a user cancellation to NativeLoginCancelled", async () => {
    login.mockRejectedValue({ code: "USER_CANCELLED", message: "cancelled" });
    const { nativeGoogleIdToken } = await import("@/features/auth/lib/nativeSocialLogin");
    const { isNativeLoginCancelled } = await import("@/features/auth/lib/nativeSocialConfig");

    const err = await nativeGoogleIdToken().catch((e: unknown) => e);
    expect(isNativeLoginCancelled(err)).toBe(true);
  });
});
