import { lazy } from "react";
import type { RouteObject } from "react-router-dom";
import { ProtectedRoute } from "@/shared/components/ProtectedRoute";

const MercadoPage = lazy(() => import("@/features/market/pages/MercadoPage"));

export const marketRoutes: RouteObject[] = [
  {
    path: "/market",
    element: (
      <ProtectedRoute>
        <MercadoPage />
      </ProtectedRoute>
    ),
  },
];
