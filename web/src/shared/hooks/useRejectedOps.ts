import { useCallback, useEffect, useRef, useState } from "react";

import { getPendingOps } from "@/shared/db/db";
import { syncManager } from "@/shared/sync/SyncManager";
import type { PendingOp, SyncOpType } from "@/shared/types/sync";

interface RejectedOps {
  /** Queued changes the server just refused, until dismissed. */
  rejected: PendingOp[];
  dismiss: () => void;
}

/**
 * Tells a screen that the server refused some of its queued changes while it
 * was open. Each rejection is reported once; ops that had already failed when
 * the screen opened are left to the sync badge.
 */
export function useRejectedOps(
  type: SyncOpType,
  isTarget?: (op: PendingOp) => boolean,
): RejectedOps {
  const [rejected, setRejected] = useState<PendingOp[]>([]);
  const isTargetRef = useRef(isTarget);
  useEffect(() => {
    isTargetRef.current = isTarget;
  });

  useEffect(() => {
    let active = true;
    let known: Promise<Set<number | undefined>>;
    const failedOps = () => getPendingOps("failed").catch(() => []);
    const idsOf = (ops: PendingOp[]) => new Set(ops.map((op) => op.id));

    known = failedOps().then(idsOf);
    const off = syncManager.onSync(() => {
      known = known.then(async (before) => {
        const failed = await failedOps();
        const fresh = failed.filter(
          (op) =>
            op.type === type &&
            !before.has(op.id) &&
            (isTargetRef.current?.(op) ?? true),
        );
        if (active && fresh.length > 0) setRejected(fresh);
        // Forgets the retried ops, so a second rejection is news again.
        return idsOf(failed);
      });
    });
    return () => {
      active = false;
      off();
    };
  }, [type]);

  const dismiss = useCallback(() => setRejected([]), []);
  return { rejected, dismiss };
}
