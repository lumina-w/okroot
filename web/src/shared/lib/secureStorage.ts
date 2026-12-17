import { SecureStoragePlugin } from "capacitor-secure-storage-plugin";

/**
 * Native-only key/value storage backed by the iOS Keychain and the Android
 * Keystore. Used for secrets (the auth session) that must not live in the
 * WebView's localStorage, which is readable by any script in the page and can
 * be evicted by iOS. Every call fails soft: a storage error never crashes the
 * app, it just behaves as "nothing stored".
 */
export const secureStorage = {
  async get(key: string): Promise<string | null> {
    try {
      const { value } = await SecureStoragePlugin.get({ key });
      return value;
    } catch {
      // The plugin rejects when the key does not exist.
      return null;
    }
  },

  async set(key: string, value: string): Promise<void> {
    try {
      await SecureStoragePlugin.set({ key, value });
    } catch {
      /* fail soft */
    }
  },

  async remove(key: string): Promise<void> {
    try {
      await SecureStoragePlugin.remove({ key });
    } catch {
      /* fail soft: removing a missing key rejects too */
    }
  },
};
