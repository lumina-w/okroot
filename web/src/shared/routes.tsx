import { lazy } from "react";
import type { RouteObject } from "react-router-dom";

const TermsPage = lazy(() => import("@/shared/pages/TermsPage"));
const PrivacyPage = lazy(() => import("@/shared/pages/PrivacyPage"));
const NotFoundPage = lazy(() => import("@/shared/pages/NotFoundPage"));

export const sharedRoutes: RouteObject[] = [
  { path: "/terms", element: <TermsPage /> },
  { path: "/privacy", element: <PrivacyPage /> },
  { path: "*", element: <NotFoundPage /> },
];
