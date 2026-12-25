<h1 align="left">
  <img src="assets/icon.png" width="32px" valign="middle">
  OKroot • UI
</h1>

![Main banner](assets/banner-main.png)

> OKroot is a production-grade React PWA for personalized nutrition, built for people with celiac disease, diabetes, and lactose intolerance in LATAM. Scan any food label for an instant, profile-aware verdict, keep an offline-first food diary, browse recipes you can actually eat, and track weekly insights, all behind JWT authentication. Deploys as an immutable Docker image to Hostinger.

[![Live Demo](https://img.shields.io/badge/Live_Demo-app.okroot.co-407bff?style=for-the-badge&logo=docker&logoColor=white)](https://app.okroot.co/login)
[![API Docs](https://img.shields.io/badge/API_Docs-app.okroot.co-407bff?style=for-the-badge&logo=swagger&logoColor=white)](https://app.okroot.co/api/schema/swagger/)
[![Backend Repo](https://img.shields.io/badge/Repository-okroot-407bff?style=for-the-badge&logo=github&logoColor=white)](https://github.com/lumina-w/okroot)

## Table of contents

- [Stack](#stack)
- [Local setup](#local-setup)
  - [pnpm scripts](#pnpm-scripts)
- [Environment variables](#environment-variables)
- [Architecture](#architecture)
  - [Auth flow](#auth-flow)
  - [Offline & sync](#offline--sync)
  - [Code splitting](#code-splitting)
- [Native app (Android / iOS)](#native-app-android--ios)
- [Testing](#testing)
- [Deploying to Hostinger](#deploying-to-hostinger)
  - [One-time setup](#one-time-setup)
  - [What's already in the repo](#whats-already-in-the-repo)
  - [CSP](#csp)
  - [Backend CORS](#backend-cors)
- [Troubleshooting](#troubleshooting)
- [Roadmap / known gaps](#roadmap--known-gaps)
- [License](#license)
- [Contact](#contact)

Related docs: [AGENTS.md](./AGENTS.md) · design system in [docs/DESIGN-SYSTEM.md](./docs/DESIGN-SYSTEM.md)

The visual source of truth is the design system library `@okroot/ui`
(`ui/`): its tokens, brand files and the variable WOFF2 builds of Bricolage
Grotesque (display) and Plus Jakarta Sans (body), with metric-adjusted fallbacks.
`globals.css` imports its theme and fonts; the build preloads the hashed font files.

## Stack

| Layer       | Choice                                                       |
| ----------- | ----------------------------------------------------------- |
| Build       | Vite 5, TypeScript 5 (strict)                               |
| UI          | React 18, React Router 7, Tailwind 4, Radix primitives      |
| State       | Zustand (client) + TanStack Query 5 (server)               |
| Forms       | react-hook-form + zod                                       |
| HTTP        | custom `fetch` wrapper (interceptor-style JWT refresh)      |
| Offline     | Dexie (IndexedDB) + background sync queue                   |
| Animation   | GSAP (`@gsap/react`)                                        |
| Icons       | lucide-react (stroke 1.8)                                   |
| Tests       | Vitest + Testing Library + MSW (happy-dom)                  |
| CI          | GitHub Actions: lint → typecheck → test → build             |
| Hosting     | Hostinger VPS, Docker, Nginx and GHCR                       |
| Native      | Capacitor 8 (Android + iOS shell of the same bundle)       |

## Local setup

```bash
# from the repository root (web/ is a workspace package)
pnpm install --frozen-lockfile
cp web/.env.example web/.env.local   # point VITE_API_BASE_URL at your backend
pnpm --filter web run dev            # http://app.okroot.localhost:5175/
```

Node 24 (root `.nvmrc`), pnpm 11.10.0 (root `packageManager`). `vite.config.ts` pins `base: "/"`, so every app route lives directly under `app.okroot.co`.

The backend must be running and CORS-permissive to the dev origin.

### pnpm scripts

| Script               | What it does                                          |
| -------------------- | ----------------------------------------------------- |
| `pnpm dev`           | Vite dev server with HMR                              |
| `pnpm build`         | `tsc --noEmit` (app project) + `vite build` → `dist` |
| `pnpm preview`       | Serve the production build locally                    |
| `pnpm build:native`  | Same as `build` in Vite mode `native` (no service worker) |
| `pnpm cap:sync`      | `build:native` + `cap sync` into `android/` and `ios/` |
| `pnpm lint`          | ESLint, zero-warnings target                          |
| `pnpm typecheck`     | `tsc --noEmit -p tsconfig.app.json`                   |
| `pnpm test`          | Vitest one-shot run                                   |
| `pnpm test:watch`    | Vitest watch mode                                     |
| `pnpm test:cov`      | Vitest + v8 coverage (`coverage/`)                    |
| `pnpm format`        | Prettier write over `src/**`                          |
| `pnpm prerelease`    | typecheck → lint → test → build + bundle-size check   |

## Environment variables

All client-exposed vars must be `VITE_`-prefixed (Vite-enforced). `VITE_API_BASE_URL` already includes the `/api` suffix; the API client appends paths like `/auth/login/` and `/scanner/analyze/` directly to it. In dev it falls back to `http://api.okroot.localhost:8002/api`; the Docker image sets it to `/api` (same origin), so one image serves staging and production.

| Variable                        | Required | Example                              | Notes                                                          |
| ------------------------------- | -------- | ------------------------------------ | -------------------------------------------------------------- |
| `VITE_API_BASE_URL`             | Native app | `https://app.okroot.co/api` | Backend base URL (with `/api`). Dev falls back to localhost; the Docker image uses `/api`. |
| `VITE_GOOGLE_CLIENT_ID`         | Google auth | Google Web client ID              | Local development and the native app. Staging and production read `GOOGLE_CLIENT_ID` from the server's `.env` when the container starts (`docker/40-runtime-config.sh` writes `/config.js`). Authorize `http://app.okroot.localhost:5175` locally and the production app origin before deployment. |
| `VITE_GOOGLE_IOS_CLIENT_ID`     | iOS app  | Google iOS client ID                 | Native iOS build only (`.env.native`). Also listed in the backend `GOOGLE_NATIVE_CLIENT_IDS`. |
| `VITE_AUTH_STORAGE_KEY`         | No       | `root.auth`                          | Storage namespace for the persisted session. Default baked in. |
| `VITE_TOKEN_REFRESH_BUFFER_SEC` | No       | `300`                                | Seconds before token expiry to trigger a silent refresh.       |

Copy `.env.example` to `.env.local` for local overrides.

## Architecture

Feature-based: each domain owns its pages, hooks, stores, API, mappers, types, components, and routes. Cross-cutting code lives in `shared/`. A feature never imports another feature.

```
src/
├── app/            App.tsx (useRoutes) · main.tsx (BrowserRouter + ErrorBoundary)
├── features/
│   ├── auth/       login, register, onboarding, profile, reset, triggers
│   ├── scanner/    label analysis, scan history, quality gate
│   ├── diary/      meals + health log (offline-first)
│   ├── recipes/    library, detail, favorites, recipe shopping list
│   ├── shopping/   CSV upload + weekly rotation (offline-first)
│   ├── insights/   weekly chart, streak, water, glycemic
│   └── payments/   subscription, monthly quota, checkout (Stripe)
│       └── <each>/ pages/ hooks/ stores/ api/ mappers/ types/ components/ routes.tsx
├── shared/
│   ├── api/        request() wrapper, apiRoutes, isApiError, authBridge
│   ├── db/         single Dexie instance + cache helpers
│   ├── sync/       SyncManager, syncService, sync store + hooks, syncApi
│   ├── connectivity/ ConnectivityManager
│   ├── components/ ErrorBoundary, ProtectedRoute, AppHeader, SyncStatusBadge
│   ├── layout/     MainLayout, PhoneFrame, NavigationProgress, RouteTransition
│   ├── ui/         design-system primitives (Button, Card, Pill, …)
│   └── hooks/ lib/ types/ pages/ routes.tsx
├── styles/         globals.css (imports the okroot-ui theme and fonts)
└── test/           Vitest setup + MSW server/handlers
```

Path alias: `@/*` → `src/*`.

### Auth flow

1. `POST /auth/login/`, `POST /auth/google/` or (iOS app) `POST /auth/apple/` returns `{ access, refresh, user }`.
2. Tokens are persisted under `VITE_AUTH_STORAGE_KEY` (localStorage on the web, Keychain/Keystore in the native app); the `request()` wrapper injects `Authorization: Bearer` on every call.
3. On `401`, the wrapper calls `POST /auth/refresh/` **once** (deduped via an in-flight promise) and retries the original request. A configurable buffer (`VITE_TOKEN_REFRESH_BUFFER_SEC`) also triggers a silent refresh before expiry.
4. Refresh failure clears the session, which drives `ProtectedRoute` to redirect to `/login`.
5. Google/Apple accounts start without a password (`user.hasPassword === false`). `ProtectedRoute` sends them to `/set-password` (`POST /auth/set-password/`) before any other screen, new or existing users alike.
6. Account deletion lives in Perfil → "Eliminar cuenta": `POST /auth/delete-account/` with the password. The backend ends every session and purges the account after 30 days; signing in again before that cancels it. The login screen shows the deletion date.

### Offline & sync

Mutations made without connectivity are queued in IndexedDB (Dexie, single instance) and flushed via `POST /sync/batch/` when the network returns. `ConnectivityManager` tracks online/offline; `SyncManager` drains the pending-ops queue. Read models (recipes, scans, etc.) cache locally so screens degrade gracefully offline.

### Code splitting

Each feature `React.lazy`-loads its pages inside its `routes.tsx`; `app/App.tsx` composes the route arrays with the `useRoutes` hook, all under a single `<Suspense>`. Vite splits vendor code automatically, so a route's first paint only pulls the chunks it needs.

## Native app (Android / iOS)

The same bundle ships as a native app through **Capacitor 8** (`capacitor.config.ts`,
app ID `co.okroot.app`). The generated projects live in `android/` and `ios/` and
are committed; their copied web assets (`public/`) are not.

```bash
pnpm cap:sync            # build:native + copy dist/ and plugins into android/ and ios/
pnpm exec cap open android   # Android Studio
pnpm exec cap open ios       # Xcode (macOS only)
```

How it differs from the web build:

- **Build mode.** `pnpm build:native` runs `vite build --mode native`: no service
  worker or web manifest (assets are local; updates ship through the stores).
  Env vars for it go in `.env.native`.
- **Session storage.** The auth session lives in the iOS Keychain / Android
  Keystore (`capacitor-secure-storage-plugin`, `@/shared/lib/secureStorage`), not
  in `localStorage`. `main.tsx` awaits `hydrateAuth()` before the first render.
- **Sign-in.** Google's web button does not work inside a WebView, so the app
  uses the OS SDKs (`@capgo/capacitor-social-login`, lazy-loaded from
  `features/auth/lib/`). iOS also shows "Continuar con Apple"
  (`POST /auth/apple/`), required by App Store guideline 4.8 when Google
  sign-in is offered.
- **No purchases.** Pro is sold on the web only. `purchasesEnabled()`
  (`@/shared/lib/platform`) is `false` in the app: no Pro tab, ProBanner,
  checkout or upgrade CTAs, and `/upgrade` + `/payments/*` redirect to `/scanner`.
  Pro status is still read from the backend and honored.
- **Links.** `app.okroot.co` links (email confirmation, password reset) open in
  the app through Universal Links / App Links (`NativeDeepLinkHandler`).
  The backend serves the verification files under `/.well-known/`.
- **Permissions.** Camera (label scanner) in `AndroidManifest.xml` and
  `Info.plist`; Associated Domains and Sign in with Apple in
  `ios/App/App/App.entitlements`. Android backups are off
  (`allowBackup="false"`) because local data includes health information.

Manual setup still needed before a store build (values that cannot live in the
repo or are not known yet):

1. Google Cloud: create the iOS and Android OAuth clients (Android needs the
   app's SHA-1). Set `VITE_GOOGLE_IOS_CLIENT_ID` in `.env.native`, and add the
   iOS client ID to the backend `GOOGLE_NATIVE_CLIENT_IDS`.
2. iOS: add the reversed iOS client ID as a URL scheme (`CFBundleURLTypes`) in
   `ios/App/App/Info.plist`, enable Sign in with Apple and Associated Domains for
   `co.okroot.app` in the Apple Developer portal, and set the signing team.
3. Backend `.env`: `CORS_ALLOWED_ORIGINS` gains `capacitor://localhost` and
   `https://localhost`; set `APPLE_CLIENT_IDS`, `APPLE_TEAM_ID` and
   `ANDROID_SHA256_CERT_FINGERPRINTS`.
4. App icons and splash screens (the projects still carry Capacitor's defaults).

CI does not build the native projects: iOS needs macOS and Xcode.

## Testing

Vitest + happy-dom + Testing Library + MSW. Tests live next to source as `*.test.ts(x)`.

```bash
pnpm test          # 205 tests across 33 files
pnpm test:cov      # writes coverage/ HTML report
```

MSW intercepts the network — `src/test/mocks/handlers.ts` is the default fixture; individual suites override via `server.use(...)`. happy-dom has limited browser APIs, so image/quality code is written fail-open.

## Deploying to Hostinger

### One-time setup

The VPS runbook lives in [`deploy/DEPLOYMENT.md`](/deploy/DEPLOYMENT.md). The
image needs no build variable.

### What's already in the repo

- `Dockerfile` - reproducible pnpm build and Nginx runtime image, built from the repository root (`docker build --file web/Dockerfile .`).
- `docker/` - the start script that writes `/config.js`, and the test of the built image (`docker/image.test.sh <image> <commit>`).
- `/version.json` - version and commit of the build, written by `vite.config.ts`.
- `nginx.conf` - root-level SPA fallback, legacy `/root/*` redirects, and cache rules for immutable assets, `index.html`, and the service worker.
- `public/images/logo.png`, `logo-192.png`, `logo-512.png`, `logo-maskable-512.png` and the favicons: copies of the library's brand files (`ui/src/assets/brands/okroot/`), kept in sync by `pnpm --filter @okroot/ui run brand:sync`.
- The root `.github/workflows/ci.yml` (`web / verify`, `web / production image`) gates pull requests that touch `web/`.
- The root `.github/workflows/cd.yml` (`web-verify`, `web-publish`) verifies, scans and publishes `ghcr.io/lumina-w/okroot-web`, then deploys it with the api.

### CSP

The public Nginx proxy in `deploy/` sets a strict `Content-Security-Policy`. Fonts are self-hosted;
Google Identity is allowed only on its required script, style, connection,
frame, and image origins. The API is same-origin under `/api` in staging and
production.

### Backend CORS

The Django backend must allow the matching deployed origin:

```python
# settings.py
CORS_ALLOWED_ORIGINS = [
    "https://stg.okroot.co",
    "https://app.okroot.co",
    "capacitor://localhost",  # native iOS app
    "https://localhost",      # native Android app
]
CORS_ALLOW_CREDENTIALS = False  # we use bearer tokens, not cookies
```

## Troubleshooting

| Symptom                                   | Fix                                                                                                     |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| Blank screen after a deploy               | A stale lazy chunk 404'd; the app auto-reloads once via `vite:preloadError`. A manual refresh fixes it. |
| Login redirect loop                       | Backend not returning a valid `access` token, or CORS blocking the response. Check the Network tab.     |
| 404 on a direct deep link (`/recipes/12`) | SPA fallback missing - verify `nginx.conf` is present in the frontend image.                            |
| Calls hit the wrong host / 404            | `VITE_API_BASE_URL` already includes `/api`; don't double it in route paths.                            |
| "Sin conexión" while online               | `ConnectivityManager` saw a failed request; confirm the backend is reachable and CORS-permissive.      |

## Roadmap / known gaps

Pending work lives in [docs/roadmap.md](docs/roadmap.md).

## License

**Proprietary, © 2026 Lúmina W S.A.S. All rights reserved.**

OKroot is **not** open source. It is proprietary software owned by Lúmina W S.A.S and licensed to end users on a subscription basis. No permission is granted to copy, modify, redistribute, sublicense, or contribute to this codebase without explicit written authorization from Lúmina W S.A.S. See the [LICENSE](./LICENSE) file for the full notice.

## Contact

![Footer banner](assets/banner-footer.png)

<h3 align="left">
  <img src="assets/logo-w.png" width="48px" valign="middle">
  Valentina Ramírez • @wavival
</h3>

> Thanks for getting here. Let's build great things.

[![LinkedIn](https://img.shields.io/badge/LinkedIn-wavival-407bff?style=for-the-badge&logo=linkedin&logoColor=white)](https://www.linkedin.com/in/wavival)
[![Instagram](https://img.shields.io/badge/Instagram-@wavival-407bff?style=for-the-badge&logo=instagram&logoColor=white)](https://www.instagram.com/wavival)
[![Email](https://img.shields.io/badge/Email-wavival.dev@luminaw.co-407bff?style=for-the-badge&logo=gmail&logoColor=white)](mailto:wavival.dev@luminaw.co)

### Planned: live product catalog

- Consume published OKroot plans, prices, limits and features from the shared product API at runtime, without a redeploy. Handle unavailable and stale data, keep display aligned with server-enforced quotas and Stripe checkout, and preserve the native app restriction on purchases. The contract and publishing workflow remain to be defined.
