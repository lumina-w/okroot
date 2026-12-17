import { Outlet, useLocation } from "react-router-dom";
import { BottomNav } from "@/shared/ui";
import { useAuthStore } from "@/features/auth/stores/auth";
import { NavigationProgress } from "@/shared/layout/NavigationProgress";
import { RouteTransition } from "@/shared/layout/RouteTransition";
import { shouldShowBottomNav } from "@/shared/layout/bottomNavVisibility";

/**
 * The 448px "device frame" that every PWA screen lives inside.
 * Rendered as a React Router layout route.
 *
 * Adds the app-shell chrome shared by all screens: a slim navigation
 * progress bar, a soft per-route entrance transition and the bottom nav,
 * which stays visible on every signed-in screen except profile and the
 * auth / onboarding flow.
 */
export function PhoneFrame() {
  const { pathname } = useLocation();
  const isAuthenticated = useAuthStore((s) => Boolean(s.access && s.user));
  const showNav = shouldShowBottomNav(pathname, isAuthenticated);

  return (
    <div className="w-full max-w-md mx-auto min-h-dvh relative bg-canvas">
      <NavigationProgress />
      <RouteTransition>
        <Outlet />
      </RouteTransition>
      {showNav && <BottomNav />}
    </div>
  );
}
