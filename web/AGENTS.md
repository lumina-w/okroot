# AGENTS.md

Working guide for AI agents and contributors on **root-front** — the OKroot PWA
frontend (personalized nutrition for people with celiac disease, diabetes, and
lactose intolerance in LATAM, by Lúmina W).

Keep changes minimal, typed, and consistent with the patterns below. UI copy is
in Spanish (es-CO); code, comments, and docs are in English.

## Lúmina W agent standard (mandatory)

Every agent (Claude Code, Codex, Cursor, Copilot or any other), on anyone's
machine or in CI, follows [`.agents/agent-standard.md`](.agents/agent-standard.md):
the Lúmina W agent standard (branches, commits, verification, collision
checks, PRs, merge limits, docs, developing inside the container). It is a
byte-for-byte copy of `docs/agent-standard.md` in
`lumina-w/engineering-standards` (`v0.16.1`): never edit it here; change it
there and recopy it. This file and `CLAUDE.md` add only what is specific to
this repo and win where they overlap.

## Commands

This repo uses **pnpm** on Node 24 (`.nvmrc`, `engines`). Docker and CI pin pnpm 11.10.0 (`packageManager`). pnpm 11 only runs the dependency build scripts allowed in `pnpm-workspace.yaml` (`allowBuilds`).

| Command            | Purpose                                             |
| ------------------ | --------------------------------------------------- |
| `pnpm dev`         | Vite dev server (http://app.okroot.localhost:5175/)      |
| `pnpm build`       | `tsc --noEmit -p tsconfig.app.json && vite build`   |
| `pnpm typecheck`   | `tsc --noEmit -p tsconfig.app.json`                 |
| `pnpm lint`        | ESLint (`--max-warnings 0`, `--report-unused-disable-directives`) |
| `pnpm test`        | Vitest one-shot (`pnpm test:watch`, `pnpm test:cov`)|
| `pnpm format`      | Prettier write over `src/**`                        |
| `pnpm prerelease`  | typecheck → lint → test → build + bundle-size check  |
| `pnpm build:native`| `build` in Vite mode `native` (no service worker)   |
| `pnpm cap:sync`    | `build:native` + `cap sync` into `android/`, `ios/` |

Before committing a change, the four gates must pass: **typecheck, lint, test, build.**

## Architecture (feature-based)

```
src/
├── app/            App.tsx (useRoutes), main.tsx (BrowserRouter + ErrorBoundary)
├── features/<f>/   one folder per domain: auth, scanner, diary, recipes,
│                   shopping, insights, payments
│   ├── pages/ hooks/ stores/ api/ mappers/ types/ components/ lib/ routes.tsx
├── shared/         cross-cutting code used by ≥2 features
│   ├── api/        request() fetch wrapper, apiRoutes, isApiError, authBridge
│   ├── db/         single Dexie instance + cache helpers
│   ├── sync/       SyncManager, syncService, sync store, sync hooks, syncApi
│   ├── connectivity/ ConnectivityManager
│   ├── components/ ErrorBoundary, ProtectedRoute, AppHeader, SyncStatusBadge,
│   │               ProBanner, UpgradePrompt
│   ├── layout/     MainLayout, PhoneFrame, NavigationProgress, RouteTransition
│   ├── ui/         design-system primitives organized by atomic design (atoms/, molecules/, organisms/) + index barrel
│   ├── hooks/      usePageTitle, useLogoutCleanup, useScanQuota, useRecentScans,
│   │               useShoppingList, useAddMeal, useStaggerReveal
│   ├── lib/        cn, constants (MEAL_TYPE_LABEL, mealSlotFromType), dateUtils,
│   │               jwtDecoder, imageUtils, gsap
│   ├── types/      shared types (MealType, MealSlot, User, …)
│   ├── pages/      TermsPage, PrivacyPage, NotFoundPage
│   └── routes.tsx
├── styles/         globals.css (imports the okroot-ui theme and fonts)
└── test/           Vitest setup + MSW server/handlers
```

Path alias: `@/*` → `src/*`.

Build output goes to `dist`. The app uses the domain root as its base path. Vite target is `es2022`.

### Hard rules

- **No cross-feature imports.** A feature imports from `@/shared/*` and its own
  folder only — never from another `@/features/<other>/*`. Anything shared by two
  features moves to `@/shared`. Cross-feature hooks (e.g. `useAddMeal`,
  `useShoppingList`, `useScanQuota`) live in `@/shared/hooks/` and wrap the
  feature-specific implementation.
- **`shared/api/client.ts` never imports from `features/`.**
- **HTTP** goes through the `request()` wrapper in `@/shared/api`. There is **no
  axios** in this project. Endpoint paths live in `@/shared/api/routes.ts` and the
  base URL already includes `/api`.
- **Server state** = TanStack Query. **Client/UI state** = Zustand (one store per
  feature, plus shared stores like sync/subscription). Don't put server data in
  Zustand except as a mirror fed by a query.
- **Offline** = a single Dexie instance in `@/shared/db`. Feature-specific cache
  helpers may live in a feature, but they import the shared instance — never new
  `Dexie()` instances.
- **Routing**: each feature exports `RouteObject[]` from `routes.tsx`; `app/App.tsx`
  composes them with the `useRoutes` hook. Keep `BrowserRouter` driven by Vite's root `BASE_URL`
  in `main.tsx`. Do **not** migrate to `createBrowserRouter`. Protected screens wrap
  in `<ProtectedRoute>`.
- **Mappers**: backend (snake_case) ↔ domain (camelCase) conversion lives in each
  feature's `mappers/`. Normalize nullables here (e.g. coalesce a nullable number
  to a safe default) so components never crash on `null`.

## Conventions

- TypeScript strict; no `any`, no `@ts-ignore`, no `eslint-disable` to force green.
  (`@typescript-eslint/no-explicit-any` is off in eslint — this is a team convention enforced by review, not the linter.)
- Lucide icons at `strokeWidth={1.8}`.
- Tailwind 4 + design tokens from `src/styles/globals.css` and `tailwind.config.ts`.
  The official design system is [`docs/DESIGN-SYSTEM.md`](./docs/DESIGN-SYSTEM.md)
  (OKroot v2.0; token source `docs/design-system/theme.css`). Every visual change
  updates that document in the same PR (§8 components, §10 screens, §13 history,
  §14 deviations). `.claude/skills/root-design/` is obsolete (Root v1.0).
- UI copy in Spanish (es-CO); identifiers, comments, docs in English.
- Tests are co-located as `*.test.ts(x)`. MSW (`src/test/mocks/handlers.ts`)
  intercepts the network; override per suite with `server.use(...)`. Env is
  happy-dom (note: browser APIs like `Image`/`createObjectURL` are limited — write
  fail-open code, e.g. `getImageDimensions` uses `createImageBitmap`).

## Native app

Capacitor 8 wraps the same bundle as `co.okroot.app` (`capacitor.config.ts`;
projects in `android/` and `ios/`). Branch on the platform only through
`@/shared/lib/platform` (`isNativeApp`, `appPlatform`, `purchasesEnabled`):

- Pro is sold on the web only. Any new price, checkout or "upgrade" UI must be
  gated by `purchasesEnabled()` (store billing rules).
- Secrets in the native app go through `@/shared/lib/secureStorage`
  (Keychain/Keystore), never `localStorage`. The auth store already does this.
- Native-only plugins are imported lazily so the web bundle does not carry them
  (see `features/auth/lib/nativeSocialConfig.ts`).
- The web build and CI gates are unchanged; native builds are manual (see
  README → Native app).
- In-app account deletion (store requirement) is `DeleteAccountSection` in
  Perfil. It needs a password, so `ProtectedRoute` forces Google/Apple accounts
  through `/set-password` first. Keep both reachable in the native app.

## Deploy

Pushes to `stg` and `main` verify the app, build and scan `Dockerfile`, then
publish immutable images to GHCR. When enabled, the workflow dispatches the
digest to the matching isolated backend stack. Host Nginx terminates TLS for
`stg.okroot.co` and `app.okroot.co`; Compose routes `/api` and the frontend on
separate loopback ports. The VPS runbook lives in
`deploy/DEPLOYMENT.md` at the repository root.

## Backend

Django API at `stg.okroot.co/api` or `app.okroot.co/api` (repo:
`api/` in this repository).
Key contracts: JWT auth with silent refresh, Google ID-token exchange at
`POST /auth/google/`, monthly scan quota at
`GET /payments/subscription/`, scan history at `/scanner/history/`. When a backend
contract changes, update the matching feature `api/` + `types/` + mappers together.
