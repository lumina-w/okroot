import { useAuthStore } from "@/features/auth/stores/auth";
import {
  FREE_MONTHLY_SCAN_LIMIT,
  useSubscription,
} from "@/features/payments/hooks/useSubscription";

/**
 * Shared hook that exposes scan-quota data.
 * Used by features that need to check scan limits (e.g. scanner, diary).
 *
 * `scanLimit` reads the free-plan cap from the authenticated user's cached
 * `/auth/me/` profile (`freeMonthlyScanLimit`), already held in the auth
 * store — no extra fetch is made here. Falls back to
 * `FREE_MONTHLY_SCAN_LIMIT` when that field is missing (no logged-in user,
 * or a profile persisted before the backend started sending it).
 */
export function useScanQuota() {
  const { isPro, scansUsed, scansRemaining } = useSubscription();
  const freeMonthlyScanLimit = useAuthStore(
    (s) => s.user?.freeMonthlyScanLimit,
  );
  const scanLimit = isPro
    ? Infinity
    : (freeMonthlyScanLimit ?? FREE_MONTHLY_SCAN_LIMIT);

  return { isPro, scanLimit, scansUsed, scansRemaining };
}
