declare global {
  interface Window {
    /** Set by /config.js before the app loads (web/docker/40-runtime-config.sh). */
    __OKROOT_CONFIG__?: { googleClientId?: string };
  }
}

/**
 * Google OAuth web client ID: the container's value in staging and production,
 * the build-time one in local development and the native app.
 */
export function googleWebClientId(): string | undefined {
  return (
    window.__OKROOT_CONFIG__?.googleClientId ||
    import.meta.env.VITE_GOOGLE_CLIENT_ID ||
    undefined
  );
}
