import { SocialLogin } from "@capgo/capacitor-social-login";
import { appPlatform } from "@/shared/lib/platform";
import { NATIVE_LOGIN_CANCELLED } from "@/features/auth/lib/nativeSocialConfig";

/**
 * Native (Capacitor) Google and Apple sign-in. Google blocks its web sign-in
 * inside embedded WebViews, so the native app uses the OS SDKs through
 * `@capgo/capacitor-social-login` and sends the resulting ID token to the same
 * backend endpoints the web uses.
 */

export class NativeLoginCancelled extends Error {
  constructor() {
    super("Inicio de sesión cancelado.");
    this.name = NATIVE_LOGIN_CANCELLED;
  }
}

let initPromise: Promise<void> | null = null;

function initialize(): Promise<void> {
  if (initPromise) return initPromise;
  const webClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;
  const iOSClientId = import.meta.env.VITE_GOOGLE_IOS_CLIENT_ID;
  initPromise = SocialLogin.initialize({
    google:
      webClientId || iOSClientId
        ? { webClientId, iOSClientId, mode: "online" }
        : undefined,
    // iOS uses the native AuthenticationServices flow: no client ID needed.
    apple: appPlatform() === "ios" ? {} : undefined,
  }).catch((err: unknown) => {
    initPromise = null;
    throw err;
  });
  return initPromise;
}

function isCancellation(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const { code, message } = err as { code?: unknown; message?: unknown };
  return (
    code === "USER_CANCELLED" ||
    (typeof message === "string" && /cancel/i.test(message))
  );
}

async function runLogin<T>(login: () => Promise<T>): Promise<T> {
  try {
    await initialize();
    return await login();
  } catch (err) {
    if (isCancellation(err)) throw new NativeLoginCancelled();
    throw err;
  }
}

/** Run the native Google sign-in and return the Google ID token. */
export async function nativeGoogleIdToken(): Promise<string> {
  const { result } = await runLogin(() =>
    SocialLogin.login({
      provider: "google",
      options: { scopes: ["email", "profile"] },
    }),
  );
  const idToken = "idToken" in result ? result.idToken : null;
  if (!idToken) throw new Error("Google no devolvió una credencial.");
  return idToken;
}

function randomNonce(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(value),
  );
  return Array.from(new Uint8Array(digest), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
}

export interface AppleCredential {
  identityToken: string;
  /** Raw nonce; Apple only sees its SHA-256 and the backend checks both match. */
  nonce: string;
  /** Apple sends the name only on the very first authorization. */
  name: string;
  /**
   * One-time authorization code. In the plugin's default (legacy) mode it
   * arrives as `accessToken.token`; the backend exchanges it for a refresh
   * token so the Apple grant can be revoked when the account is deleted.
   */
  authorizationCode: string;
}

/** Run the native Sign in with Apple flow (iOS). */
export async function nativeAppleCredential(): Promise<AppleCredential> {
  const nonce = randomNonce();
  const hashedNonce = await sha256Hex(nonce);
  const { result } = await runLogin(() =>
    SocialLogin.login({
      provider: "apple",
      options: { scopes: ["name", "email"], nonce: hashedNonce },
    }),
  );
  if (!result.idToken) throw new Error("Apple no devolvió una credencial.");
  const name = [result.profile.givenName, result.profile.familyName]
    .filter(Boolean)
    .join(" ");
  const authorizationCode =
    result.authorizationCode ?? result.accessToken?.token ?? "";
  return { identityToken: result.idToken, nonce, name, authorizationCode };
}
