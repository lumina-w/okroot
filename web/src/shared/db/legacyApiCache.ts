/**
 * Earlier service workers kept API responses here, not separated by account.
 * Nothing writes to it anymore, but the browser keeps it until it is deleted.
 */
const LEGACY_API_CACHE = "api-cache";

/** Does nothing where Cache Storage is missing (native app, plain HTTP). */
export async function deleteLegacyApiCache(): Promise<void> {
  if (!("caches" in window)) return;
  try {
    await window.caches.delete(LEGACY_API_CACHE);
  } catch {
    // Blocked storage: there is nothing stored to delete either.
  }
}
