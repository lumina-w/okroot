import { Capacitor } from "@capacitor/core";

export type AppPlatform = "web" | "ios" | "android";

/** True when running inside the Capacitor native shell (iOS or Android). */
export function isNativeApp(): boolean {
  return Capacitor.isNativePlatform();
}

/**
 * Whether this build may show the Pro purchase flow. Pro is sold on the web
 * only: App Store and Google Play require their own billing for digital
 * subscriptions, so the native app never shows prices, checkout or "upgrade"
 * calls to action. It still reads and honors the user's Pro status.
 */
export function purchasesEnabled(): boolean {
  return !isNativeApp();
}

/** The platform the app is running on. */
export function appPlatform(): AppPlatform {
  const platform = Capacitor.getPlatform();
  return platform === "ios" || platform === "android" ? platform : "web";
}
