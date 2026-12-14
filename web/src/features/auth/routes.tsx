import { lazy } from "react";
import type { RouteObject } from "react-router-dom";

import { ProtectedRoute } from "@/shared/components/ProtectedRoute";

const LoginPage = lazy(() => import("@/features/auth/pages/LoginPage"));
const RegisterPage = lazy(() => import("@/features/auth/pages/RegisterPage"));
const ResetPasswordPage = lazy(() => import("@/features/auth/pages/ResetPasswordPage"));
const ConfirmEmailPage = lazy(() => import("@/features/auth/pages/ConfirmEmailPage"));
const OnboardingPage = lazy(() => import("@/features/auth/pages/OnboardingPage"));
const ProfilePage = lazy(() => import("@/features/auth/pages/ProfilePage"));
const SetPasswordPage = lazy(() => import("@/features/auth/pages/SetPasswordPage"));

export const authRoutes: RouteObject[] = [
  // Public
  { path: "/login", element: <LoginPage /> },
  { path: "/register", element: <RegisterPage /> },
  { path: "/reset-password", element: <ResetPasswordPage /> },
  { path: "/confirm-email", element: <ConfirmEmailPage /> },

  // Mandatory for Google/Apple accounts without a password (see ProtectedRoute)
  {
    path: "/set-password",
    element: (
      <ProtectedRoute>
        <SetPasswordPage />
      </ProtectedRoute>
    ),
  },

  // Post-register only
  {
    path: "/onboarding",
    element: (
      <ProtectedRoute>
        <OnboardingPage />
      </ProtectedRoute>
    ),
  },

  // Authenticated
  {
    path: "/profile",
    element: (
      <ProtectedRoute>
        <ProfilePage />
      </ProtectedRoute>
    ),
  },
];
