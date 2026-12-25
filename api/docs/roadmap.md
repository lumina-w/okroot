# Roadmap

Pending work on this repository. Each item says what is missing and who it depends on; a closed item is deleted (its history stays in git and the pull requests).

## Contents

<!-- toc -->
- [Product](#product)
- [Product work](#product-work)
- [Backend and web integration](#backend-and-web-integration)
  - [Phase 5: Pro in the web app](#phase-5-pro-in-the-web-app)
  - [Phase 8: typed contract and browser tests](#phase-8-typed-contract-and-browser-tests)
  - [Known gaps](#known-gaps)
  - [Out of the approved scope](#out-of-the-approved-scope)
  - [Waiting on the owner (integration)](#waiting-on-the-owner-integration)
- [Deploy runner](#deploy-runner)
- [Monorepo migration](#monorepo-migration)
  - [Status (2026-12-12 10:30 COT)](#status-2026-12-12-1030-cot)
  - [Next](#next)
  - [Waiting on the owner](#waiting-on-the-owner)
  - [Inventory (2026-12-11)](#inventory-2026-12-11)
  - [Retirement](#retirement)
- [Design system library (ui)](#design-system-library-ui)
  - [Phase 2: foundations and dark mode (sections 4 and 6)](#phase-2-foundations-and-dark-mode-sections-4-and-6)
  - [Phase 3: test infrastructure (section 8)](#phase-3-test-infrastructure-section-8)
  - [Phase 4: atoms to `beta`, then `stable` (sections 5 to 7)](#phase-4-atoms-to-beta-then-stable-sections-5-to-7)
  - [Phase 5: molecules to `beta`, then `stable`](#phase-5-molecules-to-beta-then-stable)
  - [Phase 6: organisms to `beta`, then `stable`](#phase-6-organisms-to-beta-then-stable)
  - [Phase 7: consumers](#phase-7-consumers)
  - [Phase 8: design and code parity (section 10)](#phase-8-design-and-code-parity-section-10)
- [Engineering standards adoption (audit 2026-12-07)](#engineering-standards-adoption-audit-2026-12-07)
  - [Repo settings and metadata](#repo-settings-and-metadata)
  - [1. Agent and git flow text](#1-agent-and-git-flow-text)
  - [2. Enforcement layers](#2-enforcement-layers)
  - [3. Path standard](#3-path-standard)
  - [4. Pull request flow into `dev`](#4-pull-request-flow-into-dev)
  - [5. Promotion and release](#5-promotion-and-release)
  - [6. Delivery](#6-delivery)
  - [8. AI agents](#8-ai-agents)
  - [10. Environment and API reference](#10-environment-and-api-reference)
  - [Documentation standard](#documentation-standard)
  - [Security testing](#security-testing)
<!-- tocstop -->

## Product

Product-wide items: owner decisions and business work that span the OKroot repositories. The founder's decisions are kept in `luminaw-os-back`, `docs/products/okroot/`.

- [ ] **Single Pro price across API, app and landing**: decided, USD 4.99 monthly only, no annual plan and no COP. API and catalog use it (`PRO_PRICE_USD`, `seed_catalog`); `web` and `page` still show their own lists (see "Backend and web integration").
- [ ] **Shared product catalog**: integrate OKroot with the shared product catalog once its service and ownership are defined. Keep Pro pricing, Stripe checkout, scan quotas and feature availability consistent with the published values and backend enforcement. Isolate environments, validate price and terms server-side at checkout, and define secure publication, audit, rollback and outage behavior. Depends on: the catalog service (`apps/catalog` serves the OKroot side). Source: the stale PR #80.
- [ ] **Consent for sharing account facts with Lúmina OS**: OKroot records none, so the internal commercial API serves every account pseudonymously (`docs/API.md`, "Consent gap"). Define the consent and filter `apps/commercial/selectors/api.py` by it, as Mikairo does. Depends on: the owner.
- [ ] **Activate the deploy**: the `okroot-vps` runner, the `DEPLOY_ENABLED_STG`/`DEPLOY_ENABLED_PROD` variables and the other repository variables, secrets and DNS (`.github/workflows/cd.yml`, `deploy/DEPLOYMENT.md`). Phase 3 is done in code, but the VPS activation is not verified. Also in okroot-front. Depends on: the owner.

## Product work

- [ ] **Phase 2: "what is in my fridge" matcher**: no code yet (the placeholder tests were removed in `08b010d`). Source: `CLAUDE.md` phase table.
- [ ] **Single source for recipes**: make the curated catalog in `apps/recipes` (managed from Django Admin and `seed_data.py`) the only source and expose a public read-only endpoint, `GET /api/recipes/public/` (it does not exist yet), that okroot-page consumes at build time. Also in okroot-page. Source: `README.md`, status #20.
  - Every recipe stays free of gluten, lactose and added sugar.
  - The app filters recipes by the user's conditions (`is_celiaca`, `is_diabetica`, `is_lactosa`); the landing groups them by type only, without filtering by condition.
  - `RecipeAdmin` (`/admin/recipes/recipe/`): a line-by-line editor for `ingredients` and `steps` instead of raw JSON, and an importer from JSON/Markdown.
- [ ] **Revalidate the scanner prompt** with `claude-sonnet-5-5` and switch it to the informal "tú" form. Source: the 2026-05-24 audit (`luminaw-os-back`, `docs/products/okroot/audit-2026-05-24.md`), status #10.
- [ ] **Turn on the internal APIs for Lúmina OS**: deploy the private edge listener that sets `X-OKroot-Internal-Hop` (or Cloudflare Access), publish the Lúmina OS keys in `INTERNAL_COMMERCIAL_PUBLIC_KEYS`, set the `INTERNAL_*_ENABLED` flags, run `seed_catalog` and install the `commercial-daily` cron (`deploy/install-cron.sh`). Also in luminaw-os-back. Depends on: the owner.
- [ ] **Billing capability of the internal API** (`plans`, `subscriptions`, `payments` answer `capability_not_supported`): needs local payment records from the Stripe webhooks and the price decision above. Source: LW-STD-IPI roadmap 7.4.
- [ ] **Optional: Redis throttling and cache** if traffic grows. Source: the 2026-05-24 audit (`luminaw-os-back`, `docs/products/okroot/audit-2026-05-24.md`).

## Backend and web integration

Branch `feature/app-improvements`, paused by the owner on 2026-12-25, with no pull request: a single one is opened when the owner asks. Done: real nutrition targets and local dates (phase 2), the features the API already offered (phase 3), offline diary, health, favorites and market (phase 4), and the API side of phase 5. **Do not merge it before the web part of phase 5**: the API already answers 403 to free accounts on `/market/`, and `MercadoPage` still shows them a generic error.

### Phase 5: Pro in the web app

- [ ] **Plan card in the profile**: plan, renewal or end date, Cancel (`ConfirmSheet`) and Resume, shown only when `can_manage`; copy for 409 and 502.
- [ ] **`MercadoPage` for free accounts**: the Pro block of `AvoidFoodsPage`, moved to `web/src/shared/`, with no market request; also on a 403 with `code: "pro_required"` and for rejected `market` sync operations.
- [ ] **`Upgrade.tsx` from `GET /api/v1/public/plans`**: remove `PLANS`, the fallback lists and the benefits that do not exist (premium recipes, advanced insights, no ads, priority support). On failure show an error with a retry, never an invented price. A checkout 409 means the account is already Pro.
- [ ] **Everything about price stays behind `purchasesEnabled()`**, plan card included.
- [ ] **Wire `useConfirmedLogout`** (`web/src/shared/hooks/`, built and tested, used nowhere) into the logout buttons of `features/auth`: today signing out deletes unsynced changes without warning.
- [ ] **`web/docs/DESIGN-SYSTEM.md`**: the new `AvoidFoodsPage` states and the items above.

### Phase 8: typed contract and browser tests

Nothing is written yet.

- [ ] **Typed contract**: `openapi-typescript` over `api/openapi.yaml` with a drift check in CI; the web `*Backend` types derive from it.
- [ ] **`web/e2e/` with Playwright** against the real API and PostgreSQL, on its own Compose project and throwaway database, with only Anthropic and Stripe simulated outside the application code. Flows: signup and onboarding, diary, offline (needs a production build for the service worker), scan to diary, recipes and shopping, free against Pro, subscription with signed webhooks.
- [ ] **`web / e2e` job in `ci.yml`**, required by `gate`.
- [ ] **Manual walk of the seven flows in a browser**. Nothing on this branch has been checked in a browser, on a device or against real Stripe: every check so far uses mocks. Include the Dexie 5 to 6 upgrade on a device with data and the Diario after 19:00 COT.

### Known gaps

- [ ] **Offline after a reload**: Insights, the plan and quota, triggers and the diary and health week summaries have no saved copy.
- [ ] **Double Stripe charge**: with two checkouts opened before paying, the second subscription is only logged (`payments.stripe.second_subscription`); someone has to cancel and refund it by hand.
- [ ] **Catalog price drift**: changing `PRO_PRICE_USD` changes the checkout at once, but the catalog only after `seed_catalog --sync` or a manual edit.
- [ ] **`regenerate_markets --force`** deletes the items added by hand.
- [ ] **Password reset timing** can still hint that an account exists.
- [ ] **Informal "tú" copy**: voseo remains in the confirmation and reset emails, the quota and login lockout messages, the scanner error and prompt, two insights alerts and the duplicate-trigger error.

### Out of the approved scope

- [ ] **CD detects no changes**: `paths-filter` in `cd.yml` compares `stg` with the default branch; add `base: ${{ github.ref_name }}`, or nothing of this branch is built or deployed.
- [ ] **Landing**: price and benefits of `page/` (USD 4.99 monthly, no annual selector), `preguntas.astro` and `terminos.astro`.
- [ ] **Hand-made controls** replaced with `@okroot/ui`: `Progress` in Diario and Onboarding, `Spinner` in `ConfirmEmailPage`, `PaymentSuccess` and `ScannerLoadingState`, `Select` in `AddItemForm`.

### Waiting on the owner (integration)

- [ ] Merge #271 before this branch's pull request: both touch CI.
- [ ] Have a nutritionist validate the macro split (`calculate_macro_targets`), diabetes included, before production.
- [ ] In each environment: subscribe the Stripe webhook to the two `customer.subscription.*` events, run `seed_catalog` and set `CLOUDINARY_URL` (`deploy/DEPLOYMENT.md`).
- [ ] `feature/deploy-operation-scripts` also changes `web/vite.config.ts`, `.env.example`, this file, `CLAUDE.md`, `README.md`, `ci.yml` and `deploy/DEPLOYMENT.md`; the second branch to land resolves the overlap. In `vite.config.ts` keep both changes, without the `api-cache` rule.

## Deploy runner

- [ ] **Re-register the `okroot-vps` deploy runner** with `register-deploy-runner.sh --reconfigure` (user `okroot-runner`, directory `/opt/actions-runner/okroot-deploy`). Depends on: the owner.
- [ ] **Replace the old `/root/register-deploy-runner.sh` on the VPS** with the engineering-standards copy. Depends on: the owner (root SSH is closed).

## Monorepo migration

OKroot is the pilot of the product monorepo ([monorepo standard](https://github.com/lumina-w/engineering-standards/blob/main/docs/engineering-standard/monorepo-standard.md), engineering-standards v3.1.0). This repository becomes `lumina-w/okroot`: the Django project moves to `api/`, the deploy files to `deploy/`, and okroot-front, okroot-page and okroot-docs are imported as `web/`, `page/` and `docs/`, with a new `ui/` library.

### Status (2026-12-12 10:30 COT)

Everything below lives on the migration branch `chore/monorepo-prep`, pushed, with no pull request yet: the owner wants a single pull request per repository at the end of the migration.

| Phase | State | Commits |
| --- | --- | --- |
| Restructure (`api/`, `deploy/`, `ci.yml` with `gate`, unified `cd.yml`, `release.yml`) | Done | before `759016b` |
| Workspace root (pnpm 11, Turborepo, lefthook, command catalog) | Done | `759016b` |
| OpenAPI contract refreshed, JWT scheme documented | Done | `a412f62` |
| Promote all four repositories to production | Done: `dev == stg == main` in the four on 2026-12-11; okroot-back production did not redeploy (see below) | PRs back #224, front #240, page #180, docs #126 |
| Import `web/` (okroot-front `main` 9253841 plus its Node 24 and pnpm 11 branch) | Done | `629379b`, `e2e4ec2`, `80f11e2`, `f7df8c1` |
| Create `ui/` (`@okroot/ui` 1.0.0-rc.0) | Done | `cad83d5` (moves only), `f410abd` (wiring) |
| Import `page/` (okroot-page `main` 8ace7c6 plus its toolchain branch) | Done | `4d2ec8d`, `e66d475` |
| Import `docs/` (okroot-docs `main` 2c5b6f2; no site yet) | Done | `b8f2531`, `f779d31` |

Each import keeps the last month of history (cut at 2026-11-09), rewritten under its folder, and the imported tree is identical to the source. gitleaks found nothing in any imported history apart from four test fixtures in web, listed in `.gitleaksignore`.

Verified locally: frozen `pnpm install`; web lint, typecheck, 332 tests and build; ui lint, typecheck and 5 tests; page `astro check` (0 errors) and build (26 pages); the web image builds from the root with `ui/`. After merging `dev` (which brings #225) the api lint, format check, migration check, OpenAPI drift check and 583 tests passed, and the api runtime image builds with libc6 2.41-12+deb13u6.

`cad83d5` only records the file moves of `ui/` (a hook blocked the `git add` of that commit), so web does not build at that commit; `f410abd` completes it. Rewriting it needs a force push of the branch, left to the owner.

### Next

- [x] **Bring `dev` into the branch**: merged on 2026-12-12 with #225 (libc upgrade, applied to `api/Dockerfile`).
- [x] **#219** (`feature/internal-commercial-api`) was written for the old root; its `apps/catalog/` and `apps/commercial/` now live under `api/`, `ops/commercial-daily.sh` under `deploy/`.
- [ ] **Open the single pull request** `chore/monorepo-prep` into `dev` only when every migration item is done (owner rule: commits and pushes only until then; #222 and #227 were opened early and closed). Merging it needs the owner to switch the required check of `dev` to `gate`.
- [ ] **Production of okroot-back**: the `main` CD of 2026-12-11 failed on Trivy (libc, fixed by #225 on `dev`), so production still runs the previous api image. The owner decided not to block the migration on it (no users yet); it ships with the next `stg -> main` promotion.
- [x] **ui imports**: `ui/src` imports through `#ui/*` (package.json `imports`, one entry per folder with its extension so TypeScript resolves it from ui and from web) and ESLint rejects relative imports. `@/` would collide with web's alias.
- [x] **ui Storybook**: Storybook 10 on port 6016 (`pnpm dev --filter=@okroot/ui`), a story per exported component, built in `ui / verify`.
- [x] **ui Storybook a11y audit**: `test:a11y` runs axe (WCAG 2.2 AA) over every story of the built Storybook, open states included, in `ui / verify`. It found and fixed: BarChart bar labels on elements without a role, the DatePickerModal trigger name missing its visible text (2.5.3) and its calendar's `grid` role without rows.
- [x] **Per-component releases**: `release.yml` versions `api`, `web`, `ui` and `page`; each `ui-v*` release gets its Storybook as a tarball asset. No component has a tag yet, so the first release of each is 1.0.0. web, ui and page are touched only by the migration pull request, so its title must be versionable (`feat(core): ...`) or they get no release at cutover. docs joins once its site exists.
- [ ] **Title the single pull request `feat(core): ...`** so web, ui and page get their first release (see above).
- [ ] **`review / Claude Code Review` on the next normal pull request**: on the migration pull request (#228, about 1,800 imported commits) it ends in 35 ms with no model call, also after the owner renewed `CLAUDE_CODE_OAUTH_TOKEN`; the action hides Claude's output, so the cause is unconfirmed (likely the size). If it also fails on a normal pull request, re-run it with debug logging to read the error.
- [x] **docs site code**: `docs/` is an Astro workspace package rendering `@okroot/ui`, with `docs / verify` (astro check, build, axe audit of every page) and `docs-v*` releases. Publishing it (Vercel, domain, DNS) and its first guides: see `docs/roadmap.md`.

### Waiting on the owner

- [ ] Close the open pull requests of okroot-page (7) and okroot-docs (5), and disable Renovate or archive okroot-front, okroot-page and okroot-docs: Renovate merged two lockfile bumps into okroot-front `dev` after the freeze (they do not enter the monorepo; Renovate proposes them again here).
- [ ] Check that `VITE_API_BASE_URL_STG/PROD` and `VITE_GOOGLE_CLIENT_ID_STG/PROD` exist in this repository (copied by the owner; the agent token cannot read variables).
- [ ] Grant Actions write access to the `okroot-web` GHCR package once the first CD run creates it.
- [ ] Switch the required check `ci / gate` to `gate` on `dev`, `stg` and `main` right before the pull request merges, then run the per-stack checklist of `deploy/DEPLOYMENT.md`, Moving to the monorepo layout.
- [ ] Relink the Vercel project of page (Root Directory `page`, Ignored Build Step `npx turbo-ignore`) when the pull request reaches `main`.
- [x] Repository renamed to `lumina-w/okroot` by the owner (2026-12-12); references updated. Historical mentions (old image `okroot-back`, dated audit notes) keep the old name. okroot-docs is private and archived.
- [x] Local work in okroot-front and okroot-page not in the import: the brand icons, the bottom navigation fix and the standard local ports are ported (c02c0ee, 9446f32, cdc1db2); their roadmap notes are folded into `web/docs/roadmap.md`, and the uncommitted changes of okroot-page were already in the import. The old clones stay as they are until the retirement.

### Inventory (2026-12-11)

Read from the workflows on `dev`; secret values, variables and branch protection are not readable with the agent token.

- **Secrets in workflows**: `AUTOMERGE_APP_PRIVATE_KEY`, `CLAUDE_CODE_OAUTH_TOKEN`, `GITLEAKS_LICENSE` in all four; `OKROOT_BACK_DISPATCH_TOKEN` in okroot-front only, and it goes away with the unified CD.
- **Variables**: this repository reads `OKROOT_REPO_PATH_*`, `OKROOT_ENV_FILE_*`, `COMPOSE_PROJECT_NAME_*` and `DEPLOY_ENABLED_*`; okroot-front reads `VITE_API_BASE_URL_*`, `VITE_GOOGLE_CLIENT_ID_*` and its own `DEPLOY_ENABLED_*`. **Name collision**: `DEPLOY_ENABLED_STG` and `DEPLOY_ENABLED_PROD` exist in both repositories; the owner checks that the values match before the import, or they are renamed per component.
- **Environments**: `staging` and `production` here and in okroot-front; `Preview` and `Production` (Vercel) in okroot-page; none in okroot-docs.
- **Rulesets**: this repository has two branch rulesets, `Bracnh` (active) and `Branch` (disabled), both with only deletion and non-fast-forward rules; okroot-front and okroot-page have `Branch`. No ruleset requires checks; if branch protection does (not readable with the agent token), the owner switches it to `gate` right before the restructure merges.
- **Images**: `cd.yml` publishes the explicit `ghcr.io/lumina-w/okroot-api`, so the rename does not change it; `deploy/docker-compose.prod.yml` still pins `ghcr.io/lumina-w/okroot-front` until `web/` is imported as `okroot-web`.
- **Deploy**: runner `okroot-vps`; okroot-front triggers `deploy-on-dispatch.yml` here with a `repository_dispatch`; both go away with the unified `cd.yml`.
- **Toolchain**: this repository is on `uv` with `[project] version` `0.0.0`; okroot-front is on pnpm 9.12.0 and Node 20, okroot-page on npm and Node 22; okroot-docs is Markdown only.
- **References to the repository names** outside OKroot: lumina-w/agents (`README.md`, `AGENTS.md`, `ROADMAP.md`), engineering-standards (`rules/environments.json`, `rules/repo-metadata.json`, `.github/repo-sync.config.yml`, `docs/claude-git-flow.md`, `docs/shared-workflows.md`, the internal product integration docs, two shared workflows and the contract tests), lumina-w/.github `AGENTS.md`, and the `.claude/shared-git-flow.md` copies. They are updated once, after the rename.

### Retirement

- [ ] After the cutover: imported repositories read-only for two weeks, encrypted bundle to R2, then deleted by the owner (Phase 8 of the plan).

## Design system library (ui)

`ui/` (`@okroot/ui`) has components, tokens, fonts and brand files, but it does not meet the [React Design System Standard](https://github.com/lumina-w/engineering-standards/blob/main/docs/engineering-standard/react-design-system-standard.md) as amended on 2026-12-13 (engineering-standards #151, v3.1.3): tokens, component API, documentation, component status, tests, deprecation and Figma parity. Its implementation is pending, one phase per pull request into `dev`, in this order. Phase 1 is done: the package is `@okroot/ui`, as the Monorepo Standard names it (#235).

### Phase 2: foundations and dark mode (sections 4 and 6)

- [ ] **Tokens in DTCG 2025.10**: `src/tokens/tokens.json` becomes `src/tokens/okroot.tokens.json` (`$value`, `$type`, `$description`, `{palette.violet.500}` aliases); `scripts/generate-tokens.mjs` reads it.
- [ ] **One name per token**: the semantic tier takes the names the Tailwind classes use (`color.fg`, `color.canvas`, `color.action`), so token, custom property (`--okroot-color-fg`) and class (`text-fg`) match; migration table in `ui/docs/tokens.md`.
- [ ] **Missing categories**: spacing (4px base and a named scale), z-index layers, breakpoints, and semantic elevation per mode (the shadows hard-code violet today).
- [ ] **Dark mode**: a dark primitive palette and semantic tier, `data-theme="light|dark|system"` (light by default, so no product changes until it opts in) and `color-scheme`.
- [ ] **Forced colors**: `forced-colors: active` rules so focus, controls and states that rely on a shadow or background keep a border or outline in system colours.
- [ ] **Token tests**: contrast of every semantic pair in light and dark (WCAG 2.2 AA), no primitive or hard-coded colour in `atoms`, `molecules` or `organisms` (one story and one component break it today), generated files equal to the source (`tokens:check`).
- [ ] **Storybook themes**: `@storybook/addon-themes` with a light and dark switch; `test:a11y` audits every story in both themes.
- [ ] **Foundations as written MDX pages**: Colors, Typography, Spacing, Shape, Elevation, Motion, Iconography (lucide sizes and accessible names) and Brand, swatches rendered from the token source; the Foundations stories and their generated Docs pages go.
- [ ] **Docs**: `ui/docs/tokens.md`, `ui/README.md` and the token section of `web/docs/DESIGN-SYSTEM.md`.

### Phase 3: test infrastructure (section 8)

- [ ] **Interaction tests**: `@storybook/addon-vitest` with a `test:stories` script; behaviour asserted in `play` functions.
- [ ] **Visual regression**: a `test:visual` script with Playwright `toHaveScreenshot` over every story in light and dark, baselines committed and generated only in the `dev` image.
- [ ] **ui in Docker**: a `dev` stage for `ui/` so Storybook runs in Compose at `ui.okroot.localhost:6016` and `ui / verify` runs in the image instead of installing on the runner (sections 8 and 12, Container Dependencies Standard).
- [ ] **CI**: `test:stories` and `test:visual` in `ui / verify`.

### Phase 4: atoms to `beta`, then `stable` (sections 5 to 7)

Each atom gets its status tag, a Docs page from `templates/react-design-system/docs/component-docs.mdx`, a story per variant, size and state, unit, SSR and interaction tests, and the API of section 5; `stable` adds visual baselines, a recorded keyboard and screen reader review and the `forced-colors` and reduced-motion checks.

- [ ] BrandMark
- [ ] Button
- [ ] Checkbox
- [ ] Input
- [ ] Pill
- [ ] Progress
- [ ] Select
- [ ] Skeleton
- [ ] Spinner

### Phase 5: molecules to `beta`, then `stable`

- [ ] Alert, BrandLoader, Card, PasswordInput, Segmented, SelectableCard, Stepper, Toast.

### Phase 6: organisms to `beta`, then `stable`

- [ ] BarChart, ConfirmSheet, DatePickerModal, Header, Sheet, StickyBar.

### Phase 7: consumers

- [ ] **web dark mode**: web opts in to `data-theme` (system preference and a user setting) once its screens are checked in dark.
- [ ] **page adopts the library**: see `page/docs/roadmap.md` ("Adopt `@okroot/ui`").
- [ ] **docs**: its pages follow the library's themes.

### Phase 8: design and code parity (section 10)

- [ ] **Figma**: once the owner confirms the OKroot Figma library, align its variables and component names with the tokens and components, and link every `stable` component with Code Connect (`*.figma.tsx`).

## Engineering standards adoption (audit 2026-12-07)

Read-only audit against engineering-standards v1.14.1, taken on 2026-12-08 (UTC) and rechecked on 2026-12-09 against `dev`. Each item is a gap to close, normally through issue #181 `Adopt engineering-standards`. Branch protection details (reviews, admins, push allowlist) could not be read and are not listed.

### Repo settings and metadata

- [ ] **Website**: `homepage: https://app.okroot.co/api` matches `repo-metadata.json`, but drift issue lumina-w/engineering-standards#58 reports it "does not respond". Publish the API at that URL.
- [ ] **License (GitHub detection)**: `other/NOASSERTION`; see the LICENSE item below.
- [ ] **Stale ruleset**: `16298240` "Bracnh" (active, `include: []`, deletion + non_fast_forward) targets nothing. Remove it.
- [ ] **Leftover branches without an open PR**: `chore/github-hosted-runners`, `docs/recopy-git-flow-v0-19-4`, `fix/ruff-format-dev` (plus `chore/adopt-engineering-standards-v1-6-0` and `-v1-9-0` behind stale PRs #162 and #170). Close or delete.

### 1. Agent and git flow text

- [ ] **`AGENTS.md` follows the template sections**: today "Lúmina W agent standard (mandatory) / What this project is / Stack / Apps and their state / Commands / Architectural rules / Files NOT to touch / Prohibited patterns / Conventions reminder / When you're done"; Project, Commands table, Architecture map, Testing, Constraints and Related repositories are missing. Rewrite from `templates/agents/AGENTS.md`.
- [ ] **`CLAUDE.md` imports `@AGENTS.md`**: it imports only `@.agents/agent-standard.md` (line 5) and `@.claude/shared-git-flow.md` (line 288). Add the import.
- [ ] **`CLAUDE.md` limited to Critical / Claude Code**: 396 lines of project docs (Stack, Settings, Payments, Phase status...). Move the content to `AGENTS.md` and `docs/`.
- [ ] **No em-dash**: 181 em-dashes in 39 tracked files on `dev` (2026-12-09), e.g. `CLAUDE.md` line 1. Replace them.

### 2. Enforcement layers

- [ ] **Layer 1 git hooks**: the root `package.json` and `lefthook.yml` exist and `pnpm run setup` installs the hooks, but `.devcontainer/` has only `compose.yml` and `devcontainer.json`, no `install-standards.sh` and no `postCreateCommand`. Add `templates/devcontainer/install-standards.sh`.
- [ ] **Layer 3 required checks on `dev`**: at the audit, the live `dev` contexts lacked `audit / pip-audit`, `audit / bandit` and `analyze / analyze` from `flow.json` `required_checks.dev`, although the callers (`security.yml`, `codeql.yml`) are on `dev`. Run repo-sync for the repository.

### 3. Path standard

- [x] **`shared-no-parent-paths.yml` on every PR**: `.github/workflows/paths.yml` calls it; it skips vendored agent skills, the Capacitor-generated `web/android` and `web/ios` projects and the obsolete `web/.claude/skills/`. Replaces the stale PR #192.
- [x] **Ruff bans relative imports (`TID252`)**: `api/pyproject.toml` selects `TID` with `ban-relative-imports = "all"`; every relative import is now absolute from the package root.

### 4. Pull request flow into `dev`

- [ ] **`validate-pr-base` caller**: its `types` lack `auto_merge_enabled` (line 7). Add it.
- [ ] **Product CI through the shared workflows**: `ci.yml` runs local copies of the api jobs (`api / lint`, `api / migrations`, `api / tests`, `api / production image`) under the monorepo `gate` instead of calling `shared-ci-django.yml`. Replace them with the shared caller (`test-image-target: dev`, `working-directory: api`).
- [x] **`gitleaks` on every PR and push**: `ci.yml` scans each PR; the `secrets` job of `security.yml` scans every push to `dev`, `stg` and `main` and the full history weekly.
- [ ] **Claude Code Review skips bots and passes on human PRs**: it fails on every PR the automerge App touched (human PR `docs/product-catalog-roadmap`, run `47956477841`, "non-human actor: lumina-w-automerge"; agent PR #192; promotion PR #191). Fix in `lumina-w/agents` (allowed bots) or the caller.

### 5. Promotion and release

- [ ] **Promotion actually merges**: the last runs failed (`47946935919`, `48169795933` on 2026-12-08: "Not every check is green", Claude Code Review); PR #191 is open since 2026-12-07. Unblock the review check.
- [ ] **`stg`/`main` workflows current**: `stg` pins `engineering-standards@v0.26.0`, `main` pins `lumina-w/agents/...@v4`.

### 6. Delivery

- [ ] **CD through `shared-cd-docker-publish.yml`**: the build, Trivy (`CRITICAL,HIGH` with `.trivyignore`), push by digest and deploy work (stg run `47687099080`), but as a local copy in `cd.yml`.
- [ ] **Health endpoint**: `/api/health/` (`config/urls.py` line 26); the standard path is `/api/v1/health`.
- [ ] **CD does not rerun tests**: the `api-verify` job in `cd.yml` reruns lint, migrations and tests (inside the dev image) on every `stg`/`main` push.

### 8. AI agents

- [ ] **Adoption issue processed**: #181 has 7 sections pending; agent run `47930372180` ended without a PR. Stale agent PRs #162 and #170 are still open.

### 10. Environment and API reference

- [x] **Registry hostnames**: `.env.example`, the READMEs, `AGENTS.md` and `deploy/docker-compose.local.yml` use the registry hostnames (`api.okroot.localhost:8002`, `app.okroot.localhost:5175`, `ui.okroot.localhost:6016`, `db.okroot.localhost:55420`); the unregistered `okroot-back-api-docs.localhost:8008` is gone.
- [ ] **API under `/api/v1`**: routes are `api/auth/`, `api/scanner/`... (`config/urls.py`); the registry's production URL is `https://app.okroot.co/api/v1`.
- [ ] **`openapi.yaml` committed, drift check, oasdiff**: the committed file is `api/openapi.yaml` (a test in `apps/users/tests/test_api_docs.py` fails when it drifts from the generated schema), served at `/api/schema/` (not `/api/v1/schema/`); no CI regeneration and no oasdiff.
- [ ] **`.env.example` documented**: docs_check reports 9 undocumented keys (`ACCESS_TOKEN_LIFETIME`, `POSTGRES_*`, `OKROOT_EDGE_*`...).

### Documentation standard

- [ ] **README title and description**: it must open with `# OKroot Backend` and repeat the GitHub description.
- [ ] **README sections**: badges, Environments, Documentation and Security are missing.
- [ ] **`SECURITY.md`**: missing.
- [ ] **`LICENSE` from `templates/docs/licenses/PROPRIETARY`**: custom text "Root API Proprietary License", holder "Lúmina W S.A.S.".
- [ ] **`CHANGELOG.md`**: missing (required for a backend repository).
- [ ] **`docs/architecture.md`, `docs/runbooks/`**: missing.
- [ ] **Tables of contents**: missing in `README.md`, `CLAUDE.md`, `AGENTS.md`, `deploy/DEPLOYMENT.md`, `api/docs/API.md`, `.claude/CHECKPOINT.md`.
- [ ] **`shared-docs-check.yml` caller**: none.

### Security testing

- [x] **gitleaks on PR and push**: see section 4.
- [ ] **DAST**: baseline after the `stg` deploy and a full weekly scan on `stg`, signed in: no `shared-dast-zap.yml` caller and no `DAST_AUTH_*`.
