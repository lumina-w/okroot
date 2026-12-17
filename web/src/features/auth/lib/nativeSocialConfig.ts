import { appPlatform } from "@/shared/lib/platform";

/**
 * Plugin-free helpers for the native sign-in buttons, so the web bundle never
 * pulls in the native sign-in plugin (it is imported lazily on tap).
 */

/** True when Google sign-in is configured for the current native platform. */
export function isNativeGoogleConfigured(): boolean {
  if (appPlatform() === "ios")
    return Boolean(import.meta.env.VITE_GOOGLE_IOS_CLIENT_ID);
  // Android mints the ID token for the web client ID.
  return Boolean(import.meta.env.VITE_GOOGLE_CLIENT_ID);
}

export const NATIVE_LOGIN_CANCELLED = "NativeLoginCancelled";

/** True when the user closed the native sign-in sheet. */
export function isNativeLoginCancelled(err: unknown): boolean {
  return err instanceof Error && err.name === NATIVE_LOGIN_CANCELLED;
}

export function loadNativeSocialLogin() {
  return import("@/features/auth/lib/nativeSocialLogin");
}
