import type { CapacitorConfig } from "@capacitor/cli";

/**
 * Native (Android/iOS) shell for the PWA. The web bundle is built with
 * `pnpm build:native` (Vite mode "native": no service worker) and copied into
 * the native projects by `pnpm cap:sync`.
 */
const config: CapacitorConfig = {
  appId: "co.okroot.app",
  appName: "OKroot",
  webDir: "dist",
  android: {
    // The app talks only to the HTTPS API; never allow cleartext traffic.
    allowMixedContent: false,
  },
  plugins: {
    SocialLogin: {
      // Only Google and Apple are used; the rest are not bundled.
      providers: {
        google: true,
        apple: true,
        facebook: false,
        twitter: false,
      },
      logLevel: 1,
    },
  },
};

export default config;
