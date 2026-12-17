/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_BASE_URL?: string;
  readonly VITE_GOOGLE_CLIENT_ID?: string;
  /** Google OAuth iOS client ID, used only by the native iOS app. */
  readonly VITE_GOOGLE_IOS_CLIENT_ID?: string;
  readonly VITE_AUTH_STORAGE_KEY?: string;
  readonly VITE_TOKEN_REFRESH_BUFFER_SEC?: string;
  readonly VITE_APP_ENV?: "development" | "staging" | "production";
  /** Publishable keys — optional: the hosted-redirect checkout flow does not
   *  require a client SDK. Present for future embedded (Elements/Bricks) use. */
  readonly VITE_STRIPE_PUBLIC_KEY?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
