import { Navigate, useLocation } from "react-router-dom";
import { useAuthStore } from "@/features/auth/stores/auth";

export const SET_PASSWORD_PATH = "/set-password";

interface ProtectedRouteProps {
  children: React.ReactNode;
}

export function ProtectedRoute({ children }: ProtectedRouteProps) {
  const access = useAuthStore((s) => s.access);
  const user = useAuthStore((s) => s.user);
  const location = useLocation();

  if (!access || !user) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  // Google/Apple accounts must create a password before using the app: it is
  // what confirms account deletion. Only an explicit `false` from the backend
  // blocks, so a stale or older cached profile never locks anyone out.
  if (user.hasPassword === false && location.pathname !== SET_PASSWORD_PATH) {
    return (
      <Navigate to={SET_PASSWORD_PATH} replace state={{ from: location }} />
    );
  }

  // Onboarding redirect is handled at the auth entry points (LoginPage /
  // RegisterPage) — NOT here. A persistent guard bounced already-onboarded
  // users out of e.g. /profile whenever the profile was momentarily stale
  // (pre-/me-refetch), so it lives only where the user actually authenticates.
  return <>{children}</>;
}
