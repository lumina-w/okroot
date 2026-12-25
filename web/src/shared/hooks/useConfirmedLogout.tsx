import { useCallback, useRef, useState, type ReactNode } from "react";

import { countPendingOps } from "@/shared/db/db";
import { syncService } from "@/shared/sync/syncService";
import { ConfirmSheet } from "@/shared/ui";

/** A slow network must not keep someone from signing out. */
const SYNC_WAIT_MS = 5000;

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Changes that exist only on this device, waiting or rejected. */
async function countUnsavedChanges(): Promise<number> {
  try {
    const [pending, failed] = await Promise.all([
      countPendingOps("pending"),
      countPendingOps("failed"),
    ]);
    return pending + failed;
  } catch {
    // Without IndexedDB there is no queue to lose.
    return 0;
  }
}

function describeLoss(count: number): string {
  const changes =
    count === 1
      ? "Tienes 1 cambio que aún no se guarda en tu cuenta."
      : `Tienes ${count} cambios que aún no se guardan en tu cuenta.`;
  return `${changes} Si cierras sesión ahora, ${count === 1 ? "se perderá" : "se perderán"}.`;
}

export interface ConfirmedLogout {
  /** Signs out, asking first when unsaved changes would be lost. */
  requestLogout: () => Promise<void>;
  /** Saving what is queued, or signing out: disable the button. */
  isPreparing: boolean;
  /** Render it once in the page. */
  confirmLogout: ReactNode;
}

/**
 * Signing out empties the offline queue. This sends it first when there is a
 * network, and asks before losing whatever is left.
 */
export function useConfirmedLogout(
  logout: () => Promise<unknown>,
): ConfirmedLogout {
  const [unsaved, setUnsaved] = useState(0);
  const [isOpen, setIsOpen] = useState(false);
  const [isPreparing, setIsPreparing] = useState(false);
  const isBusy = useRef(false);

  const runOnce = useCallback(async (task: () => Promise<unknown>) => {
    if (isBusy.current) return;
    isBusy.current = true;
    setIsPreparing(true);
    try {
      await task();
    } finally {
      isBusy.current = false;
      setIsPreparing(false);
    }
  }, []);

  const requestLogout = useCallback(
    () =>
      runOnce(async () => {
        let count = await countUnsavedChanges();
        if (count > 0) {
          await Promise.race([
            syncService.sync().catch(() => {}),
            wait(SYNC_WAIT_MS),
          ]);
          count = await countUnsavedChanges();
        }
        if (count === 0) {
          await logout();
          return;
        }
        setUnsaved(count);
        setIsOpen(true);
      }),
    [logout, runOnce],
  );

  const confirmLogout = (
    <ConfirmSheet
      open={isOpen}
      onOpenChange={setIsOpen}
      title="¿Cerrar sesión y perder cambios?"
      description={describeLoss(unsaved)}
      confirmLabel="Cerrar sesión"
      destructive
      isPending={isPreparing}
      onConfirm={() => runOnce(logout)}
    />
  );

  return { requestLogout, isPreparing, confirmLogout };
}
