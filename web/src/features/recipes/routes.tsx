import { lazy } from "react";
import type { RouteObject } from "react-router-dom";

import { ProtectedRoute } from "@/shared/components/ProtectedRoute";

const RecetasPage = lazy(() => import("@/features/recipes/pages/RecetasPage"));
const RecetaDetailPage = lazy(() => import("@/features/recipes/pages/RecetaDetailPage"));

export const recipesRoutes: RouteObject[] = [
  {
    path: "/recipes",
    element: (
      <ProtectedRoute>
        <RecetasPage />
      </ProtectedRoute>
    ),
  },
  {
    path: "/recipes/:id",
    element: (
      <ProtectedRoute>
        <RecetaDetailPage />
      </ProtectedRoute>
    ),
  },
];
