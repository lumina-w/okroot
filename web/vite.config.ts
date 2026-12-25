import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";
import { readFileSync } from "node:fs";
import path from "node:path";
import type { Plugin } from "vite";

// The fonts come from @okroot/ui and get hashed names at build time, so the
// preload links are injected from the bundle instead of written in index.html.
function preloadFonts(): Plugin {
  return {
    name: "okroot:preload-fonts",
    apply: "build",
    transformIndexHtml(_html, ctx) {
      return Object.keys(ctx.bundle ?? {})
        .filter((file) => file.endsWith(".woff2"))
        .map((file) => ({
          tag: "link",
          attrs: { rel: "preload", href: `/${file}`, as: "font", type: "font/woff2", crossorigin: "" },
          injectTo: "head" as const,
        }));
    },
  };
}

// Which build is live: deploy/health.sh reads it.
function versionFile(): Plugin {
  return {
    name: "okroot:version-file",
    apply: "build",
    generateBundle() {
      const { version } = JSON.parse(
        readFileSync(path.resolve(__dirname, "package.json"), "utf8"),
      ) as { version: string };
      const commit = process.env.APP_COMMIT || "unknown";
      this.emitFile({
        type: "asset",
        fileName: "version.json",
        source: `${JSON.stringify({ version, commit })}\n`,
      });
    },
  };
}

export default defineConfig(({ mode }) => ({
  base: "/",
  plugins: [
    react(),
    preloadFonts(),
    versionFile(),
    VitePWA({
      // `pnpm build:native` (mode "native") ships the bundle inside the
      // Capacitor app: assets are already local and updates come through the
      // stores, so no service worker is generated or registered.
      disable: mode === "native",
      registerType: "autoUpdate",
      includeAssets: [
        "images/logo.png",
        "images/logo-192.png",
        "images/logo-512.png",
        "images/logo-maskable-512.png",
        "favicon.ico",
        "favicon-32.png",
        "robots.txt",
      ],
      manifest: {
        name: "OKroot · Nutrición personalizada",
        short_name: "OKroot",
        description:
          "Nutrición personalizada para celíacas, diabéticas e intolerantes a la lactosa. Escanea etiquetas, lleva tu diario y descubre recetas seguras.",
        theme_color: "#FAF8F5",
        background_color: "#581C87",
        display: "standalone",
        orientation: "portrait",
        scope: "/",
        start_url: "/",
        lang: "es-CO",
        categories: ["health", "food"],
        icons: [
          {
            src: "/images/logo-192.png",
            sizes: "192x192",
            type: "image/png",
          },
          {
            src: "/images/logo-512.png",
            sizes: "512x512",
            type: "image/png",
          },
          {
            src: "/images/logo-maskable-512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable",
          },
        ],
      },
      workbox: {
        globPatterns: ["**/*.{js,css,html,ico,png,svg,webp,woff2}"],
        // Written per environment when the container starts: a precached copy
        // would be the one of the build.
        globIgnores: ["**/node_modules/**/*", "config.js"],
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/app\.okroot\.co\/api\/.*/i,
            handler: "NetworkFirst",
            options: {
              cacheName: "api-cache",
              expiration: {
                maxEntries: 100,
                maxAgeSeconds: 60 * 60, // 1 hour
              },
              cacheableResponse: {
                statuses: [0, 200],
              },
            },
          },
          {
            urlPattern: /^https:\/\/fonts\.(googleapis|gstatic)\.com\/.*/i,
            handler: "CacheFirst",
            options: {
              cacheName: "google-fonts",
              expiration: {
                maxEntries: 20,
                maxAgeSeconds: 60 * 60 * 24 * 365, // 1 year
              },
              cacheableResponse: {
                statuses: [0, 200],
              },
            },
          },
        ],
      },
    }),
  ],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  server: {
    port: 5175,
    strictPort: true,
    host: true,
    headers: {
      "X-Content-Type-Options": "nosniff",
    },
  },
  build: {
    target: "es2022",
    outDir: "dist",
    emptyOutDir: true,
  },
}));
