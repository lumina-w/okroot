import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { QueryClientProvider } from "@tanstack/react-query";

import App from "@/app/App";
import { ErrorBoundary } from "@/shared/components/ErrorBoundary";
import { NativeDeepLinkHandler } from "@/shared/components/NativeDeepLinkHandler";
import { deleteLegacyApiCache } from "@/shared/db/legacyApiCache";
import { createQueryClient } from "@/shared/sync/queryClient";
import { initAuthBridge } from "@/shared/api";
import { hydrateAuth } from "@/features/auth/stores/auth";
import "@/styles/globals.css";

initAuthBridge();
void deleteLegacyApiCache();

// After a redeploy, an open tab still references old chunk hashes. A lazy
// import() then 404s — Suspense can't catch it, so without this the screen
// goes blank. Reload once (rate-limited) to fetch the fresh chunk manifest.
window.addEventListener("vite:preloadError", () => {
  const last = Number(sessionStorage.getItem("chunkReloadAt") ?? 0);
  if (Date.now() - last > 10_000) {
    sessionStorage.setItem("chunkReloadAt", String(Date.now()));
    window.location.reload();
  }
});

const queryClient = createQueryClient();

const rootEl = document.getElementById("root");
if (!rootEl) throw new Error("Missing #root element in index.html");
const root = rootEl;

// The native app keeps the session in secure storage, which is async: restore
// it before the first render so protected routes don't bounce to /login.
void hydrateAuth().finally(() => {
  createRoot(root).render(
    <StrictMode>
      <ErrorBoundary>
        <QueryClientProvider client={queryClient}>
          <BrowserRouter basename={import.meta.env.BASE_URL}>
            <NativeDeepLinkHandler />
            <App />
          </BrowserRouter>
        </QueryClientProvider>
      </ErrorBoundary>
    </StrictMode>,
  );
});
