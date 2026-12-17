import { lazy } from "react";
import type { RouteObject } from "react-router-dom";

import { ProtectedRoute } from "@/shared/components/ProtectedRoute";

const DiarioPage = lazy(() => import("@/features/diary/pages/DiarioPage"));

export const diaryRoutes: RouteObject[] = [
  {
    path: "/diary",
    element: (
      <ProtectedRoute>
        <DiarioPage />
      </ProtectedRoute>
    ),
  },
];
