import { lazy } from "react";
import { Navigate, type RouteObject } from "react-router-dom";

import { ProtectedRoute } from "@/shared/components/ProtectedRoute";
import { purchasesEnabled } from "@/shared/lib/platform";

const Upgrade = lazy(() => import("@/features/payments/pages/Upgrade"));
const PaymentSuccess = lazy(() => import("@/features/payments/pages/PaymentSuccess"));
const PaymentError = lazy(() => import("@/features/payments/pages/PaymentError"));

const webPaymentsRoutes: RouteObject[] = [
  {
    path: "/upgrade",
    element: (
      <ProtectedRoute>
        <Upgrade />
      </ProtectedRoute>
    ),
  },
  {
    path: "/payments/success",
    element: (
      <ProtectedRoute>
        <PaymentSuccess />
      </ProtectedRoute>
    ),
  },
  {
    path: "/payments/error",
    element: (
      <ProtectedRoute>
        <PaymentError />
      </ProtectedRoute>
    ),
  },
];

// Pro is sold on the web only: in the native app every payments path lands on
// the scanner instead of a checkout (App Store / Google Play billing rules).
const nativePaymentsRoutes: RouteObject[] = webPaymentsRoutes.map((route) => ({
  path: route.path,
  element: <Navigate to="/scanner" replace />,
}));

export const paymentsRoutes: RouteObject[] = purchasesEnabled()
  ? webPaymentsRoutes
  : nativePaymentsRoutes;
