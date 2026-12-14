import { lazy } from "react";
import type { RouteObject } from "react-router-dom";

import { ProtectedRoute } from "@/shared/components/ProtectedRoute";

const ScannerPage = lazy(() => import("@/features/scanner/pages/ScannerPage"));
const ScanHistoryPage = lazy(() => import("@/features/scanner/pages/ScanHistoryPage"));
const ScanDetailPage = lazy(() => import("@/features/scanner/pages/ScanDetailPage"));
const AvoidFoodsPage = lazy(() => import("@/features/scanner/pages/AvoidFoodsPage"));

export const scannerRoutes: RouteObject[] = [
  {
    path: "/scanner",
    element: (
      <ProtectedRoute>
        <ScannerPage />
      </ProtectedRoute>
    ),
  },
  {
    path: "/scanner/avoid",
    element: (
      <ProtectedRoute>
        <AvoidFoodsPage />
      </ProtectedRoute>
    ),
  },
  {
    path: "/scanner/history",
    element: (
      <ProtectedRoute>
        <ScanHistoryPage />
      </ProtectedRoute>
    ),
  },
  {
    path: "/scanner/history/:id",
    element: (
      <ProtectedRoute>
        <ScanDetailPage />
      </ProtectedRoute>
    ),
  },
];
