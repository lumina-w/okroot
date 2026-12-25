import { useSyncExternalStore } from "react";

import { connectivityManager } from "@/shared/connectivity/connectivity";

const subscribe = (onChange: () => void) =>
  connectivityManager.onChange(onChange);

export function useIsOnline(): boolean {
  return useSyncExternalStore(subscribe, () => connectivityManager.isOnline());
}
