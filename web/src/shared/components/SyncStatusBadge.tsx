import { useCallback, useEffect, useRef, useState } from "react";
import { RefreshCw, AlertCircle, Check, Loader2, Trash2 } from "lucide-react";

import { Button, Sheet } from "@/shared/ui";
import { countPendingOps, getPendingOps } from "@/shared/db/db";
import { describeOp } from "@/shared/sync/describeOp";
import { connectivityManager } from "@/shared/connectivity/connectivity";
import { syncManager } from "@/shared/sync/SyncManager";
import { useSyncStatus } from "@/shared/sync/store";
import type { PendingOp } from "@/shared/types/sync";

interface Counts {
  pending: number;
  failed: number;
}

const POLL_MS = 2000;
/** Show the green "synced" tick for this long after the last successful sync. */
const SYNCED_FLASH_MS = 4000;

export function SyncStatusBadge() {
  const [{ pending, failed }, setCounts] = useState<Counts>({
    pending: 0,
    failed: 0,
  });
  const [online, setOnline] = useState<boolean>(() =>
    connectivityManager.isOnline(),
  );
  const { syncing, last_synced } = useSyncStatus();
  const [rejected, setRejected] = useState<PendingOp[] | null>(null);
  const mounted = useRef(false);

  const refresh = useCallback(async () => {
    if (document.hidden) return;
    try {
      const [p, f] = await Promise.all([
        countPendingOps("pending"),
        countPendingOps("failed"),
      ]);
      if (mounted.current) setCounts({ pending: p, failed: f });
    } catch {
      /* IndexedDB unavailable: there is no queue to report */
    }
  }, []);

  const resolveRejected = async (action: () => Promise<unknown>) => {
    setRejected(null);
    await action();
    await refresh();
  };

  useEffect(() => {
    mounted.current = true;
    void refresh();
    const interval = setInterval(refresh, POLL_MS);
    const offConn = connectivityManager.onChange((next) => setOnline(next));
    const offSync = syncManager.onSync(() => void refresh());
    return () => {
      mounted.current = false;
      clearInterval(interval);
      offConn();
      offSync();
    };
  }, [refresh]);

  const recentlySynced =
    online &&
    pending === 0 &&
    failed === 0 &&
    last_synced != null &&
    Date.now() - last_synced.getTime() < SYNCED_FLASH_MS;

  // Nothing worth showing: online, idle, queue empty, no recent sync flash.
  if (online && !syncing && pending === 0 && failed === 0 && !recentlySynced) {
    return null;
  }

  const STATUS =
    "inline-flex items-center gap-1 font-body text-label-md leading-[1.4] text-fg-inverse";
  const PILL =
    "inline-flex items-center gap-1 rounded-full bg-on-action/15 px-2 py-[3px] font-body text-eyebrow font-semibold leading-none tracking-normal text-fg-inverse";

  return (
    <div
      className="mx-5 mt-3.5 flex items-center gap-2.5 rounded-control bg-accent px-3.5 py-2.5"
      role="status"
      aria-live="polite"
    >
      {!online && (
        <>
          <span
            className="h-2 w-2 shrink-0 rounded-full bg-warning-fill"
            aria-hidden="true"
          />
          <span
            className="flex-1 font-body text-label-md leading-[1.4] text-fg-inverse"
            aria-label="Sin conexión"
          >
            Sin conexión. Todo se guarda aquí y se sincroniza solo.
          </span>
        </>
      )}
      {online && syncing && (
        <span className={STATUS} aria-label="Sincronizando">
          <Loader2
            size={14}
            strokeWidth={1.8}
            aria-hidden="true"
            className="animate-spin"
          />
          Sincronizando…
        </span>
      )}
      {online && recentlySynced && !syncing && (
        <span className={STATUS} aria-label="Sincronizado">
          <Check size={14} strokeWidth={2} aria-hidden="true" />
          Sincronizado
        </span>
      )}
      {online && failed > 0 && !syncing && (
        <span className="flex-1 font-body text-label-md leading-[1.4] text-fg-inverse">
          {failed === 1
            ? "Un cambio no se pudo guardar."
            : `${failed} cambios no se pudieron guardar.`}
        </span>
      )}
      {pending > 0 && (
        <span className={PILL} aria-label={`${pending} operaciones pendientes`}>
          <RefreshCw size={12} strokeWidth={1.8} aria-hidden="true" />
          {pending}
        </span>
      )}
      {failed > 0 && (
        <button
          type="button"
          onClick={() =>
            void getPendingOps("failed").then(setRejected, () => {})
          }
          className={`${PILL} cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-on-accent`}
          aria-label={`${failed} operaciones fallidas. Toca para revisarlas.`}
        >
          <AlertCircle size={12} strokeWidth={1.8} aria-hidden="true" />
          {failed}
        </button>
      )}
      <Sheet
        open={rejected !== null}
        onOpenChange={(open) => {
          if (!open) setRejected(null);
        }}
        title="Cambios sin guardar"
        description="El servidor no aceptó estos cambios. Puedes intentarlo de nuevo o descartarlos."
      >
        <ul className="m-0 flex list-none flex-col gap-2 p-0 font-body text-body-md text-fg">
          {(rejected ?? []).map((op) => (
            <li key={op.id}>{describeOp(op)}</li>
          ))}
        </ul>
        <div className="flex flex-row gap-2.5 pt-2">
          <Button
            variant="secondary"
            fullWidth
            onClick={() =>
              void resolveRejected(() => syncManager.discardFailed())
            }
            icon={<Trash2 size={18} strokeWidth={1.8} aria-hidden="true" />}
          >
            Descartar
          </Button>
          <Button
            fullWidth
            onClick={() => void resolveRejected(() => syncManager.retryFailed())}
            icon={<RefreshCw size={18} strokeWidth={1.8} aria-hidden="true" />}
          >
            Reintentar
          </Button>
        </div>
      </Sheet>
    </div>
  );
}
