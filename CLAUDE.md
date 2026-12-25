# CLAUDE.md — Root Backend

## Lúmina W agent standard

@.agents/agent-standard.md

Byte-for-byte copy of `docs/agent-standard.md` in
`lumina-w/engineering-standards` (`v0.16.1`). Not edited here. The rest of
this file is specific to this repo and wins where they overlap.

## What this project is

Root is a nutrition PWA backend built with Django + DRF + PostgreSQL.
Target users: people with celiac disease, diabetes, and/or lactose intolerance.
This repo is the okroot monorepo: the Django API in `api/`, the React + Vite web
app in `web/` (imported from `lumina-w/okroot-front`; its own guide is `web/CLAUDE.md`)
the design system `@okroot/ui` in `ui/` (foundation tokens, brand files, fonts,
Tailwind theme and components; guide in `ui/docs/tokens.md`, consumed
by web as `workspace:^`, versioned but never published) and the Astro landing page
in `page/` (imported from `lumina-w/okroot-page`, deployed by Vercel with Root
Directory `page`; its own guide is `page/CLAUDE.md`). `docs/` (imported from
`lumina-w/okroot-docs`) is the public customer docs site (`docs.okroot.co`), a
static Astro site that renders `@okroot/ui` components to HTML; its publication is
pending (`docs/roadmap.md`).

## Owner

Valentina Ramírez — Founder & CEO, Lúmina W S.A.S.
GitHub: wavival
The codebase is proprietary (see `LICENSE`); not open source.

## Stack

- Python 3.12
- Django 5.2 + Django REST Framework 3.18
- PostgreSQL (SQLite fallback in dev)
- SimpleJWT for authentication
- Anthropic API for AI-powered label scanning
- Cloudinary for image storage
- Stripe for subscription payments
- Docker, GHCR, Nginx and Hostinger for production deployment

## Project structure

The Django project is the `api/` component of the okroot monorepo; every
path in this file under `apps/` and `config/` is relative to `api/`.
`deploy/` holds what the VPS runs (compose files, nginx, deploy, backup and
cron scripts). All apps live inside `apps/`. Never create apps at the root level.

```
apps/
├── users/      # Auth + profile + onboarding + TDEE + triggers    : implemented
├── scanner/    # Food label scanning via Anthropic + monthly quota: implemented
├── diary/      # Daily food log + macros + health log             : implemented
├── recipes/    # Curated recipe library + favorites + shopping    : implemented
├── insights/   # Weekly summary, streak, glycemic, water          : implemented
├── market/     # Weekly market from a base-food catalog           : implemented
├── payments/   # Subscriptions + Stripe + webhooks                : implemented
├── sync/       # Offline-first batch sync + idempotency log        : implemented
├── catalog/    # Product catalog: public read + Lúmina OS editing  : implemented
└── commercial/ # Internal API for Lúmina OS (no billing yet)       : implemented
```

`catalog` and `commercial` follow the shared Lúmina W contracts vendored in
`contract/` (see `contract/README.md`) instead of this repo's envelope, and
`commercial` owns the opaque account id (`AccountKey`): never expose `User.pk`
outside OKroot.

## Settings structure

- `config/settings/base.py` — shared settings
- `config/settings/development.py` — dev overrides (DEBUG=True, SQLite fallback, throttles off)
- `config/settings/production.py` — prod overrides (strict, HSTS, proxy SSL header, DB cache, secure cookies)
- Default: `DJANGO_SETTINGS_MODULE=config.settings.development`

## Project conventions

### Django app layout

Every app in `apps/` follows this mandatory structure:

- `models.py` — models and database logic
- `services.py` — ALL business logic goes here
- `views.py` — orchestration only: call a service, return a `Response`
- `serializers.py` — validation and serialization
- `urls.py` — app routes
- `admin.py` — model registration for the Django admin
- `tests/` — folder with `test_models.py`, `test_services.py`, `test_views.py`

### Services vs views rule

- Views do NOT contain business logic
- Views do NOT call the Anthropic API directly
- Views do NOT make complex ORM queries
- All of the above lives in `services.py`

### HTTP response format

Every successful response uses the envelope:

```json
{"data": ..., "message": "..."}
```

Errors use:

```json
{"error": "...", "detail": "..."}
```

with the appropriate HTTP status code. Use `get_object_or_404` instead of
letting a `DoesNotExist` turn into a 500.

### Default authentication

All endpoints require JWT unless explicitly stated otherwise. Public endpoints
(no auth): `POST /api/auth/register/`, `POST /api/auth/login/`,
`POST /api/auth/google/`, `POST /api/auth/apple/`, `POST /api/auth/refresh/`, `POST /api/auth/password-reset/`,
`POST /api/auth/password-reset-confirm/`, `POST /api/auth/confirm-email/`, and
the Stripe webhook (`POST /api/payments/webhook/stripe/`,
which authenticates by signature instead of JWT), and the two native app-link
files (`GET /.well-known/apple-app-site-association`, `GET /.well-known/assetlinks.json`),
which return the raw JSON Apple and Google expect instead of the envelope.
`GET /api/health/` is also public (liveness probe), and so is the product
catalog under `GET /api/v1/public/` (product, features, plans, FAQs,
parameters). Everything under `/internal/` authenticates Lúmina OS with a
signed service assertion instead of a user JWT (docs/API.md).

### API reference (OpenAPI)

`/api/schema/` (YAML), `/api/docs/` (Swagger UI) and `/api/redoc/` (ReDoc) are
for Lumina W developers only: `IsAdminUser` via `SPECTACULAR_SETTINGS`
`SERVE_PERMISSIONS`, with JWT or a Django admin session (anonymous 401,
non-staff 403). No `/v1/` prefix because the API itself is unversioned.
Swagger/ReDoc assets come from `drf-spectacular-sidecar` (no CDN) and the two
UI pages send `API_DOCS_CONTENT_SECURITY_POLICY` (`config/api_docs.py`).
`/internal/` routes are dropped from the schema by a preprocessing hook.
The committed contract is `api/openapi.yaml`: regenerate it with
`pnpm run api:openapi` after changing an endpoint or serializer, or the
drift test in `apps/users/tests/test_api_docs.py` fails. `apps/users/schema.py`
documents `ActiveAccountJWTAuthentication` as the bearer JWT scheme.

### Migrations

- Never edit a migration that has already been applied
- Always run `makemigrations --dry-run` before `makemigrations`
- Name migrations descriptively if Django generates a generic name
- Migrations are committed — never in `.gitignore`

### Tests

- Each app has its own `tests/` folder
- One file per layer: `test_models.py`, `test_services.py`, `test_views.py`
- Service tests mock the Anthropic API and the payment providers — never hit the real APIs
- Always test: happy path, unauthenticated (401), invalid data (400)
- Run `make test` (`python manage.py test apps/` in the `dev` image) before any important commit (719 tests today)

### Linting and formatting

- Tool: **Ruff** (replaces black + isort + flake8)
- Config in `api/pyproject.toml` (`[tool.ruff]`)
- `make lint` — check
- `make format` — apply formatting
- `make lint-fix` — auto-fix what it can
- Migrations are excluded from linting
- Tests have `flake8-bugbear` (`B`) disabled by their nature

### Naming

- Models: PascalCase singular (`ScanEntry`, `MealEntry`, `Recipe`)
- Serializers: `ModelNameSerializer`, `ModelNameCreateSerializer` if input differs
- Views: `ModelNameListView`, `ModelNameDetailView`, `ModelNameViewSet`
- URLs: kebab-case (`/api/scanner/history/`, `/api/diary/entries/`)
- Files: snake_case
- Constants: UPPER_SNAKE_CASE, at the top of the file or in `apps/appname/constants.py`

### Adding a new app

1. `python manage.py startapp <name>` inside `apps/`
2. Move it under `apps/<name>/` manually if needed
3. Create the `tests/` folder with `__init__.py`
4. Register it in `config/settings/base.py` as `"apps.<name>"`
5. Create `apps/<name>/urls.py` and include it from `config/urls.py`
6. Never create apps at the project root

### Hard rules

- Never hardcode API keys — always read from the environment via `django-environ`
- Never let 500s happen where 404s belong — use `get_object_or_404`
- All Markdown docs (README, CLAUDE.md, AGENTS.md, docs/) are written in English

## Authentication

- JWT via SimpleJWT
- Google login verifies ID tokens server-side against `GOOGLE_CLIENT_ID` plus
  `GOOGLE_NATIVE_CLIENT_IDS` (iOS/Android clients of the native app)
- Sign in with Apple (`POST /api/auth/apple/`) verifies the identity token with
  Apple's JWKS (PyJWT), checks `aud` against `APPLE_CLIENT_IDS` and a required
  nonce. Users are linked through `SocialAccount (provider, subject)` because
  Apple only guarantees the email on some sign-ins
- Native app (Capacitor, `okroot-front`): calls from `capacitor://localhost`
  (iOS) and `https://localhost` (Android), which must be in `CORS_ALLOWED_ORIGINS`.
  Pro is sold on the web only; the native app never opens a checkout
- Google/Apple accounts start without a password; `has_password` in the
  profile drives a mandatory "create your password" step in the app, served by
  `POST /api/auth/set-password/`
- Account deletion (`POST /api/auth/delete-account/`, password required) sets
  `User.deletion_requested_at`, cancels the Stripe renewal (no refund) and
  blacklists every refresh token. `ActiveAccountJWTAuthentication` rejects
  access tokens of a pending account. Any sign-in within
  `ACCOUNT_DELETION_GRACE_DAYS` (30) cancels it; after that the daily
  `purge_deleted_accounts` cron revokes the Apple grant (refresh token kept
  encrypted in `SocialAccount`, see `apps/users/crypto.py`) and deletes the
  user, cascading every related row
- Access token: 60 min
- Refresh token: 7 days, rotates on use, blacklisted after rotation
- Header format: `Authorization: Bearer <access_token>`
- Login is protected by django-axes (lockout after 5 failures in 10 min per IP)

## User model

Custom model at `apps/users/models.py`. Uses email as USERNAME_FIELD (no username).
Key fields: `is_celiaca`, `is_diabetica`, `is_lactosa`, `fit_goal`,
`weight_kg`, `height_cm`, `age`, `activity_level`, `tdee_kcal`,
`daily_calorie_target`, `onboarding_complete`, `is_pro`, `is_email_verified`,
`prefer_local_ingredients`. Personal scanner overrides live in the related
`UserTrigger` model. External sign-in identities (Apple) live in `SocialAccount`.

## TDEE calculation

Lives in `apps/users/utils.py`.
Uses the Mifflin-St Jeor equation.
Always call `calculate_tdee()` and `calculate_calorie_target()` from utils —
never inline the formula anywhere else.

## Scanner

- The Anthropic call and all parsing live in `apps/scanner/services.py`
  (`analyze_scan_image`). The system prompt is condition-aware and folds in the
  user's confirmed `UserTrigger` ingredients.
- `ScanEntry` stores: `verdict`, `risk_level`, `brand`, `macros` (JSON parsed
  from the nutrition table, never fabricated), `unreadable_reason` (set only
  when an `unknown` verdict is caused by an unreadable image), cross-
  contamination flag, `hidden_ingredients`, `suggested_complements`,
  `idempotency_key`.
- An `unknown` verdict always replaces the model text with actionable copy
  (see `_UNREADABLE_MESSAGES` / `_UNREADABLE_DEFAULT`) — this is intentional and
  test-enforced; do not "fix" it to keep the raw model text.
- The API-error fallback returns a graceful `unknown` entry without consuming
  quota.

## Monthly scan quota

The free tier is capped at `FREE_MONTHLY_SCAN_LIMIT` (30) scans per calendar
month (UTC); Pro is unlimited. All logic lives in `apps/payments/services.py`:

- **Counter on `Subscription`.** `scans_used` (PositiveInteger) + `scans_period_start`
  (first of the current month). A lazy reset (`reset_scan_period_if_needed`)
  zeroes the counter when a new month starts — no cron needed.
- **Atomic reserve-before-use.** The scanner flow calls `reserve_scan_quota(user)`
  BEFORE the model call: it locks the subscription row (`select_for_update`),
  applies the reset, and either consumes one scan or raises `ScanQuotaExceeded`.
  This closes the check-then-increment race, so concurrent requests can't
  oversubscribe the cap.
- **Refund on failure.** If the model call fails, `refund_scan_quota(user)`
  returns the reserved scan (floored at zero). Idempotency replays return before
  reserving, so they never consume quota.
- **The view keeps a fast pre-check** (`check_scan_quota`) for an immediate 429,
  and also catches `ScanQuotaExceeded` raised from the service (concurrent race).

## Payments

- Stripe (USD) hosted checkout (MercadoPago was retired); all provider calls
  live in `apps/payments/services.py` (SDK clients are thin-wrapped for mocking).
- Webhooks are signature-verified and idempotent by `external_subscription_id`
  (a redelivery never grants a second period).
- `activate_pro` mirrors the plan onto `User.is_pro` (a user-facing cache); the
  scanner quota keys off `Subscription.is_pro`.
- Stripe renewals: `invoice.paid` (`renew_stripe_subscription`) sets the
  period to the one Stripe billed (forward only, so redeliveries are no-ops),
  reactivates a row the expiry cron already downgraded, and skips accounts
  pending deletion. Invoices map to the user by subscription id, then by the
  `user_id` metadata the checkout copies onto the Stripe subscription
- Pro is enforced here, not only in the app: `IsPro`
  (`apps/payments/permissions.py`) guards every `/api/market/` route and
  `GET /api/scanner/avoid/` with a 403 and `code: "pro_required"`; the sync
  batch rejects `market` operations of free accounts one by one.
- `POST /api/payments/subscription/cancel/` and `/resume/` set
  `cancel_at_period_end` in Stripe; Pro lasts until the period ends. The
  `customer.subscription.updated` and `.deleted` webhooks mirror changes made
  in Stripe. A webhook that fails answers 500 so Stripe retries it.
- `python manage.py expire_subscriptions` (VPS cron) downgrades expired Pro
  plans back to free.

## CI runner: GitHub-hosted `ubuntu-latest`

CI and automation jobs of the app repos (`*-back`, `*-front`) run on GitHub-hosted
`ubuntu-latest` runners. The shared workflows in `lumina-w/engineering-standards` get it through
`runner-label: ubuntu-latest`. Only the `*-docs` and `*-page` repos stay on the org's
ephemeral `[self-hosted, build, lumina-w]` runner, which runs one job at a time for every
repo in the org: an app job there would queue behind them (and deadlock when a job waits
for checks that need the same runner).
## Deploy runner: persistent `[okroot-vps]`, deploy only

The VPS only runs staging and production: it pulls images by digest and never builds or pushes
anything. `cd.yml` → `api-publish` builds, scans and pushes `okroot-api` on `ubuntu-latest`.
`cd.yml` → `web-publish` does the same for `okroot-web`.
Only `cd.yml` → `deploy` runs on OKroot's own
persistent runner on the shared VPS (`okroot-vps`, org level, `--no-default-labels`, separate from
TerraCore's `terracore-vps`). These jobs have `contents: read` and `packages: read` only, log in to
GHCR with the job's `GITHUB_TOKEN` in a per-job `DOCKER_CONFIG` and log out at the end, so no registry
credential persists on the VPS. The runner only dials out to github.com and deploys in place
(`deploy/deploy.sh`), with no SSH and no `HOSTINGER_*` key. Its user is in the `docker` group, which
is root-equivalent on the VPS: keep that label on that push job only, never on `ci.yml` or
any job that runs for `pull_request`. Setup: `deploy/DEPLOYMENT.md` → Deploy runner.

## Git

<!-- shared-git-flow:start -->

### Shared git flow

@.claude/shared-git-flow.md

<!-- shared-git-flow:end -->

**CI in this repo.** `.github/workflows/ci.yml` runs on pull requests only (opened, synchronize, reopened), not on push. A `changes` job decides which components the PR touched. When `api/` changed, every api job builds the `dev` stage of `api/Dockerfile` (with `PYTHON_VERSION` from `api/.python-version`) and runs inside it, with `api/` mounted; nothing installs on the runner. `api / lint` (`ruff check` + `ruff format --check`) runs first; `api / migrations` (`makemigrations --check --dry-run`) and `api / tests` (`manage.py test apps/` against a PostgreSQL 16 service) wait for it; `api / production image` builds the `runtime` stage after both. When `ui/` changed, `ui / verify` checks that the generated token CSS and the apps' brand-file copies are up to date (`tokens:check`, `brand:check`), then runs its lint, typecheck, Vitest, the Storybook build and a WCAG 2.2 AA audit of every story (Playwright + axe). When `page/` changed, `page / verify` runs `astro check` and the Astro build (Vercel deploys it, not `cd.yml`). When `docs/` or `ui/` changed, `docs / verify` runs `astro check`, the build and a WCAG 2.2 AA audit of every page in its sitemap (Playwright + axe). When `web/` or `ui/` changed (web builds `@okroot/ui` from source), `web / verify` (lint, typecheck, Vitest, build on the runner with the workspace lockfile) and then `web / production image` (`web/Dockerfile` from the root) run. When `deploy/` changed, `deploy / scripts` checks the syntax of the deploy scripts and runs `deploy/tests/`. When a `package.json`, `lefthook.yml`, `scripts/` or `.nvmrc` changed, `workspace` installs the pnpm workspace from the frozen lockfile and checks that every root script is described and every Turborepo task resolves. `gate`, the only required check, needs every job and `gitleaks`, and fails when one failed or was cancelled.

**CD and releases.** `cd.yml` runs on push to `stg` and `main`: it builds and pushes `ghcr.io/lumina-w/okroot-api` only when `api/` changed and `ghcr.io/lumina-w/okroot-web` only when `web/`, `ui/` or the lockfile changed, and redeploys the VPS stack when any of them or `deploy/` changed. `release.yml` versions each component on its own: `api`, `web`, `ui`, `page` and `docs`, each with `<component>-vX.Y.Z-rc.N` on `stg`, `<component>-vX.Y.Z` on `main`, its own `CHANGELOG.md` and the version in its manifest (`[project] version` of `api/pyproject.toml`, `version` of each `package.json`), plus the product manifest `docs/versions.json`. A `ui-v*` release also gets the built Storybook as a `storybook-<tag>.tar.gz` asset.

### Issue labels

- `dev-ft-ready`: triggers the dev agent (GitHub Actions)
- `testing-qa-ready`: triggers QA E2E (OpenClaw)
- `testing-sec-ready`: triggers security SAST/DAST
- `priority:critical` / `priority:high` / `priority:medium` / `priority:low`
- `feature`, `bug`

## Commands allowed without confirmation

Read-only and local verification: `git status|log|diff|branch -a`, `make lint`,
`make format`, `make test`, `ruff check .`, `ruff format . --check`,
`python manage.py check`, `python manage.py makemigrations --dry-run`.

## Task done criteria

- `make lint` (`ruff check .`) and `ruff format . --check` clean
- `make test` (`python manage.py test apps/`, 719 tests as of this writing) passing
- If models changed: a generated, descriptively-named migration committed alongside,
  and `python manage.py makemigrations --check --dry-run` clean (CI runs it)
- CLAUDE.md/README updated if the change touches deps, migrations, models, endpoints,
  routes, env vars, commands, or CI

## Do not

- Do NOT use `django-rest-auth` or `dj-rest-auth`
- Do NOT put frontend code, HTML, or templates anywhere
- Do NOT use `pip`, `pipenv` or `poetry`, and do not install anything on the host. Declare a
  dependency in `api/pyproject.toml` (`[project] dependencies` for runtime, the `dev` dependency
  group for tooling), run `make lock` to refresh the hashed `uv.lock`, then `make up` to rebuild
- Do NOT create migrations manually — always use `makemigrations`
- Do NOT modify `AUTH_USER_MODEL` after the initial migration
- Do NOT add fields to the User model without checking this file first
- Do NOT commit `.env` — `.env.example` only
- Do NOT put Anthropic API calls in views — always in `services.py`

## Phase status

- Phase 0 ✅ — Project setup, custom User model, JWT auth, TDEE calculation,
  django-axes brute-force protection, DRF throttling, OpenAPI schema.
- Phase 1 ✅ — Scanner (Anthropic + risk levels + trigger overrides),
  Diary (DayLog + MealEntry + DailyHealthLog + week summary),
  Recipes (curated library + auto-filter by condition + favorites +
  shopping list), Insights (weekly summary + streak + glycemic +
  water tracker), Sync (offline-first batch + idempotency), Market
  (weekly market from a base-food catalog).
- Phase 2 ⏳ — "What's in my fridge" matcher (planned, not yet
  implemented; the placeholder tests were removed in `08b010d`).
- Phase 3 ✅ — Monetization: Payments backend (apps/payments — Subscription
  model, Stripe checkout, signed webhooks, free/Pro plan limits,
  monthly scan quota, auto-downgrade via `expire_subscriptions`). Scanner v2
  (brand + macros parsing + unreadable reasons). Frontend deploy integration ✅.

## Deployment target

- Platform: Hostinger VPS with Docker Compose. CI builds and scans the separate
  `okroot-web` and `okroot-api` images, pushes immutable digests to GHCR, and
  the VPS only pulls them. No application image is built on the VPS.
- Environment variables live in the untracked VPS `.env` file, never in code.
- Deploy: pull both application images, back up PostgreSQL, run `migrate
  --noinput` and `createcachetable`, then recreate the Compose services.
- Health check: `GET /api/health/` (plain Django view, no DB, no DRF auth or
  throttling). Used by `deploy/deploy.sh`, and both Compose files.
- Production trusts `X-Forwarded-Proto` (`SECURE_PROXY_SSL_HEADER`) behind
  Nginx, and uses `DatabaseCache` (the `django_cache` table) so DRF
  throttle counters are shared across Gunicorn workers.
- Static files: WhiteNoise (`CompressedManifestStaticFilesStorage`).
- Runbook: `deploy/DEPLOYMENT.md`. Staging and production use isolated Compose
  projects behind host Nginx. `deploy/validate-production.sh` must pass before any
  deploy; `deploy/deploy-front.sh` (manual web rollback) restores the previous
  digest if the internal health check fails.

## Offline-first sync

The PWA frontend buffers changes while offline (scans; meal create, update and
delete; health logs; favorite add and remove; shopping items; market update and
delete) and drains them through `POST /api/sync/batch/`
when the device reconnects. Decisions worth knowing before touching this
code:

- **Idempotency lives in `services.py`, not views.** Every offline-capable
  create endpoint accepts an optional `idempotency_key` (UUID v4) and
  forwards it to its service. The service checks
  `(user, idempotency_key)` first and returns the existing row on a hit —
  same return shape, no duplicate insert. Don't replicate this logic in
  views or serializers.
- **Two fields on each affected model.** `ScanEntry`, `MealEntry`, and
  `RecipeFavorite` carry `idempotency_key` (UUID, unique, nullable) and
  `synced_at` (DateTime, nullable). Online posts leave both NULL; sync'd
  rows are stamped on creation. `idempotency_key` is immutable once set.
- **`PendingOperation` is the replay ledger.** The batch endpoint
  writes one row per `idempotency_key` with `status = synced | failed`.
  For updates and deletes, `_apply_once` commits the change and its row in one
  transaction, so a replayed key applies nothing.
  The actual entity lives in its own app. No payload contents are stored
  in `PendingOperation` (the client keeps them until acked).
- **No server-side retry.** A per-op failure goes into the response's
  `failed[]` list and that's the end of the server's responsibility. The
  client retries on its next sync.
- **JWT lifetimes are unchanged.** 60 min access / 7 day refresh,
  rotating. Sync does not relax these — a 401 from `/api/sync/batch/`
  means the user must re-authenticate.
- **Logging.** Use the `apps.sync.services` logger
  (`sync.batch.{start,op_failed,done}`) — don't add per-app sync logs.

See `api/docs/API.md` for the public endpoint contract.
