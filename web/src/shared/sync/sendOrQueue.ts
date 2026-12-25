import { isApiError } from "@/shared/api";
import { connectivityManager } from "@/shared/connectivity/connectivity";

/** The request got no answer; it may or may not have reached the server. */
export function isNetworkError(err: unknown): boolean {
  return isApiError(err) && err.status === 0 && err.code === "network_error";
}

interface SendOrQueue<T> {
  send: () => Promise<T>;
  /**
   * Stores the change and returns what to show meanwhile. A create must queue
   * the idempotency key `send` used, so the replay cannot duplicate it.
   */
  queue: () => Promise<T>;
  /** Skip the request, e.g. when older changes to the same row are queued. */
  queueOnly?: boolean;
}

/**
 * Sends a change, or queues it for `/sync/batch/` when there is no network,
 * including a connection lost mid-request. Either way the change is saved, so
 * it resolves; only an answer from the server (or a failed write to the local
 * queue) rejects.
 */
export async function sendOrQueue<T>({
  send,
  queue,
  queueOnly = false,
}: SendOrQueue<T>): Promise<T> {
  if (!queueOnly && connectivityManager.isOnline()) {
    try {
      return await send();
    } catch (err) {
      if (!isNetworkError(err)) throw err;
    }
  }
  return queue();
}
