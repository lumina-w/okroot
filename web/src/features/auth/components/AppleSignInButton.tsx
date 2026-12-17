import { useState } from "react";
import { appPlatform } from "@/shared/lib/platform";
import type { AppleCredential } from "@/features/auth/lib/nativeSocialLogin";
import {
  isNativeLoginCancelled,
  loadNativeSocialLogin,
} from "@/features/auth/lib/nativeSocialConfig";

interface AppleSignInButtonProps {
  onCredential: (credential: AppleCredential) => Promise<void>;
  disabled?: boolean;
}

/**
 * "Continuar con Apple", rendered only in the native iOS app (App Store
 * guideline 4.8 requires it next to Google sign-in). Black style per Apple's
 * Human Interface Guidelines.
 */
export function AppleSignInButton({
  onCredential,
  disabled = false,
}: AppleSignInButtonProps) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (appPlatform() !== "ios") return null;

  const handleClick = async () => {
    setError(null);
    setBusy(true);
    try {
      const { nativeAppleCredential } = await loadNativeSocialLogin();
      const credential = await nativeAppleCredential();
      // Backend errors surface through the page's mutation error.
      await onCredential(credential).catch(() => undefined);
    } catch (err) {
      if (!isNativeLoginCancelled(err)) {
        setError("No fue posible iniciar sesión con Apple.");
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        disabled={disabled || busy}
        onClick={() => void handleClick()}
        className="inline-flex h-14 w-full items-center justify-center gap-2 rounded-control bg-inverse px-6 font-body text-body-lg font-semibold text-on-action transition-[transform,opacity] duration-200 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-40"
      >
        <svg
          width="16"
          height="18"
          viewBox="0 0 814 1000"
          fill="currentColor"
          aria-hidden="true"
        >
          <path d="M788.1 340.9c-5.8 4.5-108.2 62.2-108.2 190.5 0 148.4 130.3 200.9 134.2 202.2-.6 3.2-20.7 71.9-68.7 141.9-42.8 61.6-87.5 123.1-155.5 123.1s-85.5-39.5-164-39.5c-76.5 0-103.7 40.8-165.9 40.8s-105.6-57-155.5-127C46.7 790.7 0 663 0 541.8c0-194.4 126.4-297.5 250.8-297.5 66.1 0 121.2 43.4 162.7 43.4 39.5 0 101.1-46 176.3-46 28.5 0 130.9 2.6 198.3 99.2zm-234-181.5c31.1-36.9 53.1-88.1 53.1-139.3 0-7.1-.6-14.3-1.9-20.1-50.6 1.9-110.8 33.7-147.1 75.8-28.5 32.4-55.1 83.6-55.1 135.5 0 7.8 1.3 15.6 1.9 18.1 3.2.6 8.4 1.3 13.6 1.3 45.4 0 102.5-30.4 135.5-71.3z" />
        </svg>
        Continuar con Apple
      </button>
      {error ? (
        <p role="alert" className="m-0 text-center text-caption text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}
