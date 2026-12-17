export type ConnectivityState = "online" | "offline";

type StateListener = (state: ConnectivityState) => void;
type OnlineListener = (online: boolean) => void;

/**
 * Single source of truth for online/offline state. Window listeners are bound
 * eagerly in the constructor, so `isOnline()` always reflects reality without a
 * separate `init()` call. Exposes both the `subscribe(state)` and the
 * `onChange(online)` APIs so every caller drives the same singleton.
 */
class ConnectivityManager {
  private state: ConnectivityState;
  private stateListeners: Set<StateListener> = new Set();
  private onlineListeners: Set<OnlineListener> = new Set();

  constructor() {
    const initialOnline =
      typeof navigator !== "undefined" ? navigator.onLine !== false : true;
    this.state = initialOnline ? "online" : "offline";

    if (typeof window !== "undefined") {
      window.addEventListener("online", () => this.setState("online"));
      window.addEventListener("offline", () => this.setState("offline"));
    }
  }

  /** No-op: listeners bind in the constructor. Kept for API compatibility. */
  init(): void {}

  /** No-op: the app-lifetime singleton never tears down its window listeners. */
  destroy(): void {}

  private setState(next: ConnectivityState): void {
    if (this.state === next) return;
    this.state = next;
    const online = next === "online";
    this.stateListeners.forEach((l) => {
      try {
        l(next);
      } catch {
        /* one listener must not block others */
      }
    });
    this.onlineListeners.forEach((l) => {
      try {
        l(online);
      } catch {
        /* one listener must not block others */
      }
    });
  }

  getState(): ConnectivityState {
    return this.state;
  }

  isOnline(): boolean {
    return this.state === "online";
  }

  /** Subscribe to the string state. Returns an unsubscribe fn. */
  subscribe(listener: StateListener): () => void {
    this.stateListeners.add(listener);
    return () => {
      this.stateListeners.delete(listener);
    };
  }

  /** Subscribe to a boolean online flag. Returns an unsubscribe fn. */
  onChange(listener: OnlineListener): () => void {
    this.onlineListeners.add(listener);
    return () => {
      this.onlineListeners.delete(listener);
    };
  }
}

export const connectivityManager = new ConnectivityManager();
export type { ConnectivityManager };
