import { defineConfig } from "astro/config";
import react from "@astrojs/react";
import sitemap from "@astrojs/sitemap";
import tailwindcss from "@tailwindcss/vite";

// Config runs in Node at build time, not through Vite, so it reads process.env.
const SITE_URL = process.env.PUBLIC_SITE_URL || "https://docs.okroot.co";

export default defineConfig({
  output: "static",
  trailingSlash: "always",
  site: SITE_URL,
  // Local port from the environment standard (docs.okroot.localhost:4403).
  server: { port: 4403 },
  // React only renders @okroot/ui components to static HTML: no client
  // directive, no JavaScript shipped.
  integrations: [react(), sitemap()],
  vite: { plugins: [tailwindcss()] },
  devToolbar: { enabled: false },
});
