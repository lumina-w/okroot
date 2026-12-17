import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { X } from "lucide-react";

import { useAuthStore } from "@/features/auth/stores/auth";
import { purchasesEnabled } from "@/shared/lib/platform";

const DISMISS_KEY = "root.proBanner.dismissed";

function readDismissed(): boolean {
  if (typeof sessionStorage === "undefined") return false;
  return sessionStorage.getItem(DISMISS_KEY) === "1";
}

/**
 * App-wide upgrade prompt: an `ink` bar right below the top bar on every
 * authenticated screen. Hidden for Pro users, on the upgrade/payment pages,
 * once dismissed (per session), and always in the native app (no purchases).
 */
export function ProBanner() {
  const user = useAuthStore((s) => s.user);
  const isPro = user?.isPro ?? false;
  const { pathname } = useLocation();
  const [dismissed, setDismissed] = useState(readDismissed);

  const onUpgradeFlow =
    pathname === "/upgrade" || pathname.startsWith("/payments");
  const visible =
    purchasesEnabled() &&
    Boolean(user) &&
    !isPro &&
    !dismissed &&
    !onUpgradeFlow;

  if (!visible) return null;

  const dismiss = () => {
    setDismissed(true);
    try {
      sessionStorage.setItem(DISMISS_KEY, "1");
    } catch {
      /* ignore */
    }
  };

  return (
    <div className="mx-5 mt-3.5 flex h-11 items-center gap-2 rounded-control bg-accent pl-4 pr-1.5">
      <Link
        to="/upgrade"
        className="flex-1 font-body text-label-md leading-[1.25] text-fg-inverse"
      >
        Pásate a <strong className="font-bold">OKroot Pro</strong> · escaneos
        ilimitados
      </Link>
      <Link
        to="/upgrade"
        className="inline-flex h-[30px] items-center rounded-full bg-action px-3 font-body text-eyebrow font-semibold leading-none tracking-normal text-on-action focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-on-accent"
      >
        Ver
      </Link>
      <button
        type="button"
        onClick={dismiss}
        aria-label="Cerrar aviso"
        className="grid h-8 w-8 place-items-center rounded-full text-fg-inverse/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-on-accent"
      >
        <X size={14} strokeWidth={2} aria-hidden="true" />
      </button>
    </div>
  );
}
