import { lazy } from "react";
import type { RouteObject } from "react-router-dom";

import { ProtectedRoute } from "@/shared/components/ProtectedRoute";

const InsightsPage = lazy(() => import("@/features/insights/pages/InsightsPage"));

export const insightsRoutes: RouteObject[] = [
  {
    path: "/insights",
    element: (
      <ProtectedRoute>
        <InsightsPage />
      </ProtectedRoute>
    ),
  },
];
