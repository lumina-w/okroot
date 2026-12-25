import "@testing-library/jest-dom/vitest";
import "fake-indexeddb/auto";
import { afterAll, afterEach, beforeAll, beforeEach, vi } from "vitest";
import { cleanup } from "@testing-library/react";

import { server } from "@/test/mocks/server";

beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterAll(() => server.close());

/**
 * Empties every store with the raw API: importing the app's Dexie instance here
 * would load it before a test file can mock it, and deleting the database would
 * break the connection it keeps open.
 */
async function resetIndexedDb(): Promise<void> {
  for (const { name } of await globalThis.indexedDB.databases()) {
    if (!name) continue;
    await new Promise<void>((resolve, reject) => {
      const open = globalThis.indexedDB.open(name);
      open.onerror = () => reject(open.error);
      open.onsuccess = () => {
        const conn = open.result;
        const stores = Array.from(conn.objectStoreNames);
        const done = () => {
          conn.close();
          resolve();
        };
        if (stores.length === 0) return done();
        const tx = conn.transaction(stores, "readwrite");
        for (const store of stores) tx.objectStore(store).clear();
        tx.oncomplete = done;
        tx.onerror = () => reject(tx.error);
      };
    });
  }
}

beforeEach(async () => {
  localStorage.clear();
  await resetIndexedDb();
});

afterEach(() => {
  server.resetHandlers();
  cleanup();
  vi.restoreAllMocks();
});
