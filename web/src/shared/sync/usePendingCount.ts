import { useEffect, useState } from "react";

import { countPendingOps } from "@/shared/db/db";
import {
  connectivityManager,
  type ConnectivityState,
} from "@/shared/connectivity/connectivity";

const POLL_INTERVAL_MS = 5_000;

export interface PendingStatus {
  count: number;
  connectivity: ConnectivityState;
}

export const usePendingCount = (): PendingStatus => {
  const [count, setCount] = useState(0);
  const [connectivity, setConnectivity] = useState<ConnectivityState>(
    connectivityManager.getState(),
  );

  useEffect(() => {
    let cancelled = false;
    const refresh = async () => {
      try {
        const n = await countPendingOps("pending");
        if (!cancelled) setCount(n);
      } catch {
        /* ignore — IndexedDB may be unavailable during teardown */
      }
    };
    void refresh();
    const id = setInterval(refresh, POLL_INTERVAL_MS);
    const unsub = connectivityManager.subscribe((s) => {
      setConnectivity(s);
      if (s === "online") void refresh();
    });
    return () => {
      cancelled = true;
      clearInterval(id);
      unsub();
    };
  }, []);

  return { count, connectivity };
};
