import { useEffect, useRef, useState } from "react";
import { Button } from "@/shared/ui";
import { isNativeApp } from "@/shared/lib/platform";
import { googleWebClientId } from "@/shared/lib/runtimeConfig";
import {
  isNativeGoogleConfigured,
  isNativeLoginCancelled,
  loadNativeSocialLogin,
} from "@/features/auth/lib/nativeSocialConfig";

interface GoogleCredentialResponse {
  credential?: string;
}

interface GoogleIdentityServices {
  accounts: {
    id: {
      initialize: (options: {
        client_id: string;
        callback: (response: GoogleCredentialResponse) => void;
      }) => void;
      renderButton: (
        parent: HTMLElement,
        options: {
          type: "standard";
          theme: "outline";
          size: "large";
          shape: "pill";
          text: "continue_with";
          width: number;
          locale: "es";
        },
      ) => void;
    };
  };
}

declare global {
  interface Window {
    google?: GoogleIdentityServices;
  }
}

const GOOGLE_SCRIPT_ID = "google-identity-services";
const GOOGLE_SCRIPT_SRC = "https://accounts.google.com/gsi/client";
let googleScriptPromise: Promise<void> | null = null;

function loadGoogleIdentityServices(): Promise<void> {
  if (window.google?.accounts.id) return Promise.resolve();
  if (googleScriptPromise) return googleScriptPromise;

  googleScriptPromise = new Promise((resolve, reject) => {
    const handleLoad = () => resolve();
    const handleError = () => {
      googleScriptPromise = null;
      reject(
        new Error("No fue posible cargar el inicio de sesión con Google."),
      );
    };

    const existing = document.getElementById(GOOGLE_SCRIPT_ID);
    if (existing) {
      existing.addEventListener("load", handleLoad, { once: true });
      existing.addEventListener("error", handleError, { once: true });
      return;
    }

    const script = document.createElement("script");
    script.addEventListener("load", handleLoad, { once: true });
    script.addEventListener("error", handleError, { once: true });
    script.id = GOOGLE_SCRIPT_ID;
    script.src = GOOGLE_SCRIPT_SRC;
    script.async = true;
    script.defer = true;
    document.head.appendChild(script);
  });

  return googleScriptPromise;
}

interface GoogleSignInButtonProps {
  onCredential: (credential: string) => Promise<void>;
  disabled?: boolean;
}

export function GoogleSignInButton(props: GoogleSignInButtonProps) {
  return isNativeApp() ? (
    <NativeGoogleSignInButton {...props} />
  ) : (
    <WebGoogleSignInButton {...props} />
  );
}

function GoogleLogoIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M17.64 9.205c0-.638-.057-1.252-.164-1.841H9v3.482h4.844a4.14 4.14 0 0 1-1.797 2.715v2.258h2.909c1.702-1.567 2.684-3.875 2.684-6.614Z"
      />
      <path
        fill="#34A853"
        d="M9 18c2.43 0 4.468-.806 5.956-2.181l-2.91-2.258c-.805.54-1.835.859-3.046.859-2.344 0-4.328-1.585-5.037-3.715H.956v2.332A9 9 0 0 0 9 18Z"
      />
      <path
        fill="#FBBC05"
        d="M3.963 10.705A5.41 5.41 0 0 1 3.682 9c0-.592.102-1.168.281-1.705V4.963H.956A9 9 0 0 0 0 9c0 1.45.347 2.824.956 4.037l3.007-2.332Z"
      />
      <path
        fill="#EA4335"
        d="M9 3.58c1.321 0 2.507.454 3.441 1.346l2.581-2.581C13.464.893 11.426 0 9 0A9 9 0 0 0 .956 4.963l3.007 2.332C4.672 5.165 6.656 3.58 9 3.58Z"
      />
    </svg>
  );
}

/** Custom "Continuar con Google" button matching OKroot `Button` design tokens (`variant="secondary"`, `size="lg"`). */
function GoogleButtonFace({
  disabled = false,
  onClick,
}: {
  disabled?: boolean;
  onClick?: () => void;
}) {
  return (
    <Button
      type="button"
      variant="secondary"
      size="lg"
      fullWidth
      disabled={disabled}
      onClick={onClick}
      icon={<GoogleLogoIcon />}
    >
      Continuar con Google
    </Button>
  );
}

function NativeGoogleSignInButton({
  onCredential,
  disabled = false,
}: GoogleSignInButtonProps) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!isNativeGoogleConfigured()) return <GoogleButtonFace disabled />;

  const handleClick = async () => {
    setError(null);
    setBusy(true);
    try {
      const { nativeGoogleIdToken } = await loadNativeSocialLogin();
      const idToken = await nativeGoogleIdToken();
      // Backend errors surface through the page's mutation error.
      await onCredential(idToken).catch(() => undefined);
    } catch (err) {
      if (!isNativeLoginCancelled(err)) {
        setError("No fue posible iniciar sesión con Google.");
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-2">
      <GoogleButtonFace
        disabled={disabled || busy}
        onClick={() => void handleClick()}
      />
      {error ? (
        <p role="alert" className="m-0 text-center text-caption text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}

function WebGoogleSignInButton({
  onCredential,
  disabled = false,
}: GoogleSignInButtonProps) {
  const clientId = googleWebClientId();
  const containerRef = useRef<HTMLDivElement>(null);
  const onCredentialRef = useRef(onCredential);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    onCredentialRef.current = onCredential;
  }, [onCredential]);

  useEffect(() => {
    const container = containerRef.current;
    if (!clientId || !container || disabled) return;

    let active = true;
    setError(null);

    void loadGoogleIdentityServices()
      .then(() => {
        if (!active || !window.google || !containerRef.current) return;

        window.google.accounts.id.initialize({
          client_id: clientId,
          callback: (response) => {
            if (!response.credential) return;
            void onCredentialRef
              .current(response.credential)
              .catch(() => undefined);
          },
        });
        window.google.accounts.id.renderButton(containerRef.current, {
          type: "standard",
          theme: "outline",
          size: "large",
          shape: "pill",
          text: "continue_with",
          width: Math.max(240, Math.min(400, container.clientWidth)),
          locale: "es",
        });
      })
      .catch((loadError: unknown) => {
        if (!active) return;
        setError(
          loadError instanceof Error
            ? loadError.message
            : "No fue posible cargar el inicio de sesión con Google.",
        );
      });

    return () => {
      active = false;
      container.replaceChildren();
    };
  }, [clientId, disabled]);

  if (!clientId) {
    return <GoogleButtonFace disabled />;
  }

  return (
    <div className="flex w-full flex-col gap-2">
      <div className="relative w-full">
        <GoogleButtonFace disabled={disabled} />
        <div
          ref={containerRef}
          aria-hidden="true"
          className={[
            " absolute inset-0 flex items-center justify-center overflow-hidden rounded-control opacity-[0.01]",
            "[&>div]:!w-full [&_iframe]:!h-14 [&_iframe]:!w-full",
            disabled ? "pointer-events-none" : "cursor-pointer",
          ].join(" ")}
        />
      </div>
      {error ? (
        <p role="alert" className="m-0 text-center text-caption text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}
