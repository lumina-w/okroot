import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { useIsMutating } from "@tanstack/react-query";
import { BrandLoader } from "@/shared/ui";
import { useGlobalLoaderStore } from "@/shared/stores/globalLoader";

const NAVIGATION_LOADER_MS = 460;

/**
 * App-wide OKroot loader overlay. Activates automatically on:
 * - Page-to-page navigation (`pathname` transitions)
 * - Active React Query mutations (login, logout, register, delete, etc.)
 * - Direct mutating API requests (saving profile, changing password, etc.)
 */
export function GlobalLoader() {
  const { pathname } = useLocation();
  const isMutating = useIsMutating() > 0;
  const hasPendingRequest = useGlobalLoaderStore((s) => s.pendingCount > 0);
  const [navigating, setNavigating] = useState(false);
  const isFirstRender = useRef(true);

  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }

    if (
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }

    setNavigating(true);
    const timer = window.setTimeout(() => {
      setNavigating(false);
    }, NAVIGATION_LOADER_MS);

    return () => window.clearTimeout(timer);
  }, [pathname]);

  if (!navigating && !isMutating && !hasPendingRequest) {
    return null;
  }

  return <BrandLoader />;
}
