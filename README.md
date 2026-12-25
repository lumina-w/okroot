<h1 align="left">
  <img src="assets/icon.png" width="32px" valign="middle" alt="OKroot logo">
  OKroot • API
</h1>

![Main banner](assets/banner-main.png)

> OKroot is the backend for a nutrition PWA built for people living with celiac disease, diabetes, and/or lactose intolerance. Authenticated users scan food labels for an AI risk verdict tailored to their conditions, log meals and health signals, discover safe recipes, and track weekly progress. It deploys to a Hostinger VPS with Docker Compose and Nginx.

[![Live Demo](https://img.shields.io/badge/Live_Demo-app.okroot.co-407bff?style=for-the-badge&logo=docker&logoColor=white)](https://app.okroot.co/)
[![API Docs](https://img.shields.io/badge/API_Docs-app.okroot.co-407bff?style=for-the-badge&logo=swagger&logoColor=white)](https://app.okroot.co/api/docs/)
[![Frontend Repo](https://img.shields.io/badge/Frontend_Repo-okroot--front-407bff?style=for-the-badge&logo=github&logoColor=white)](https://github.com/lumina-w/okroot-front)

## Table of contents

1. [Tech stack](#tech-stack)
2. [Features](#features)
3. [Quick start](#quick-start)
4. [Environment variables](#environment-variables)
5. [API reference](#api-reference)
6. [Database](#database)
7. [Testing](#testing)
8. [Development](#development)
9. [Deployment](#deployment)
10. [License](#license)
11. [Contact](#contact)

## Tech stack

| Layer | Technology |
|---|---|
| **Language** | Python 3.12 |
| **Framework** | Django 5.2 + Django REST Framework 3.18 |
| **Database** | PostgreSQL (production), SQLite fallback for local dev |
| **Authentication** | JWT via `djangorestframework-simplejwt` 5.3 + Google ID-token verification via `google-auth` 2 |
| **AI** | Claude (`claude-sonnet-5-5`) via the official Anthropic Python SDK (`anthropic` 0.30) for food-label analysis |
| **Image storage** | Cloudinary (`django-cloudinary-storage`) for recipe and avatar images |
| **Payments** | Stripe (hosted checkout + signed webhooks) |
| **API docs** | OpenAPI 3 schema + Swagger UI + ReDoc via `drf-spectacular` 0.29 |
| **Security** | `django-axes` brute-force lockout, DRF throttling, strict CSP middleware, production security headers |
| **Static files** | WhiteNoise (`CompressedManifestStaticFilesStorage`) |
| **WSGI server** | Gunicorn |
| **CORS** | `django-cors-headers` 4.4 |
| **Config** | `django-environ` (env-driven, `dj-database-url`-style DB URLs) |
| **Lint / format** | Ruff (replaces black + isort + flake8) |
| **Deployment** | Hostinger VPS, Docker Compose, Nginx, GHCR |

## Features

- **Authentication & accounts**, Email-only custom user model (no username). Registration with password validation, JWT login, verified Google ID-token login (web and native clients), Sign in with Apple (identity token checked against Apple's JWKS with a nonce, identities linked through `SocialAccount`), token refresh with rotation + blacklist, logout, password reset, email confirmation, and an authenticated `/me/` profile with onboarding + TDEE targets.
- **Password for social accounts**, Google/Apple accounts start without a password; `has_password` in the profile drives a mandatory "create your password" step served by `/api/auth/set-password/`.
- **Account deletion**, In-app deletion confirmed with the password (`/api/auth/delete-account/`): cancels the Stripe renewal (no refund), ends every session and schedules the purge after a 30-day grace period. Signing in again within the period cancels it; afterwards a daily cron revokes the Apple grant and deletes the user with all their data.
- **Native app support**, The Capacitor app (`co.okroot.app`) calls the same API: native CORS origins, Google native client IDs, and the `/.well-known/apple-app-site-association` and `/.well-known/assetlinks.json` app-link files. Pro is sold on the web only.
- **AI food-label scanner**, Submit a label photo (base64); Claude returns a condition-aware verdict (`safe / trace_risk / contains / needs_complement / unknown`), risk level, cross-contamination flag, hidden problematic ingredients, parsed nutrition macros, suggested complements, and, when a label is unreadable, a specific actionable reason. Per-condition prompting and personal trigger overrides.
- **Monthly scan quota**, Free tier is capped at **30 scans per calendar month** (Pro is unlimited). The counter resets lazily on the 1st (no cron) and is consumed atomically under a row lock, concurrent requests can't oversubscribe the cap, and a failed analysis refunds the reserved scan.
- **Diary**, Per-day food log (`DayLog` + `MealEntry`) with automatic macro totals, a daily health log (`DailyHealthLog`) for symptoms/water/sleep, and a rolling week summary.
- **Recipes**, Curated recipe library auto-filtered by the user's conditions, recommendations, favorites, a per-recipe shopping list, and a persistent shopping-list with checkable items. Optional local-ingredient availability filtering.
- **Insights**, Weekly nutrition summary, logging streak, glycemic classification, and a water tracker.
- **Weekly market**, Generated weekly shopping market from a base-food catalog, with editable per-user items.
- **Payments & subscriptions**, Pro plan purchasable via Stripe (USD). Hosted checkout, signature-verified webhooks (idempotent by external id), monthly Stripe renewals through `invoice.paid`, cancel and resume, and auto-downgrade of expired subscriptions.
- **Offline-first sync**, The PWA buffers changes (scans, meals, health logs, favorites, shopping and market ops) while offline and drains them through one idempotent batch endpoint; per-op failures are reported without blocking the batch.
- **Auto-generated API docs**, Swagger UI at `/api/docs/`, ReDoc at `/api/redoc/`, and the OpenAPI 3 schema at `/api/schema/`, generated from view signatures and serializers. Staff accounts only (JWT or Django admin session); assets are self-hosted via `drf-spectacular-sidecar`.
- **Production hardening**, Trusts `X-Forwarded-Proto` behind Nginx, HSTS + secure cookies + nosniff when `DEBUG=False`, a strict Content-Security-Policy that allows Cloudinary images, and a shared DB cache so DRF throttle counters stay consistent across Gunicorn workers.
- **719 automated tests**, Covering every app's models, services, and views (auth flows, Apple sign-in, account deletion, scanner verdicts + quota, diary, recipes, insights, market, payments + webhooks, sync idempotency, product catalog, internal API for Lúmina OS). External providers are mocked, so the suite runs offline and deterministically.

## Quick start

### Prerequisites

- Docker with the Compose plugin, Node 24 with `pnpm@11.10.0` (or `make`). Python, PostgreSQL and every dependency run in containers; nothing installs on the workstation.
- An [Anthropic API key](https://console.anthropic.com/) (needed for the scanner to function; the endpoint degrades to a graceful `unknown` verdict without one)

### 1. Clone and install

```bash
git clone https://github.com/lumina-w/okroot.git
cd okroot
```

Dependencies are declared in `api/pyproject.toml` and locked with hashes in `api/uv.lock`. They install only when the `dev` image of `api/Dockerfile` builds. After changing a dependency, run `make lock` and then `make up`.

With Node and pnpm, `pnpm run setup` installs the workspace tools and git hooks and builds the `dev` image; `pnpm run help` lists every command (`pnpm run dev`, `pnpm run test`, `pnpm run check`, `pnpm run db:migrate`...). They run the api in the same container as `make`.

### 2. Configure environment

```bash
cp .env.example .env.local
```

Then edit `.env.local`. Compose points `DATABASE_URL` at its own PostgreSQL 16 service, so local dev needs no extra setup; add an `ANTHROPIC_API_KEY` to exercise the scanner. See [Environment variables](#environment-variables) for the full list.

### 3. Migrate and create a superuser

```bash
make migrate
make superuser
```

### 4. Run the dev server

```bash
make up
```

This builds the `dev` image and starts the API (Django `runserver` with the source bind-mounted) and PostgreSQL 16. The API is available at **http://api.okroot.localhost:8002/api/**

Interactive Swagger UI (staff only, log in at `/admin/` first): **http://api.okroot.localhost:8002/api/docs/**

Django admin: **http://api.okroot.localhost:8002/admin/**

To try the production image behind Nginx instead, use `deploy/docker-compose.local.yml` (see its header). It serves the same address, so stop `make up` first.

### Try it with curl

```bash
# Register
curl -X POST http://api.okroot.localhost:8002/api/auth/register/ \
  -H "Content-Type: application/json" \
  -d '{"email":"you@example.com","password":"StrongPass123!","name":"You"}'

# Login (save the access token from the response)
ACCESS=$(curl -s -X POST http://api.okroot.localhost:8002/api/auth/login/ \
  -H "Content-Type: application/json" \
  -d '{"email":"you@example.com","password":"StrongPass123!"}' \
  | python -c "import sys,json; print(json.load(sys.stdin)['data']['access'])")

# Read your profile
curl http://api.okroot.localhost:8002/api/auth/me/ -H "Authorization: Bearer $ACCESS"
```

## Environment variables

All variables load from a `.env` file in the project root (via `django-environ`). `.env.example` documents every variable with where to obtain it and whether it's required. `DEBUG` is **not** an env var, it's hardcoded per settings module (`True` in development, `False` in production); switch by changing `DJANGO_SETTINGS_MODULE`.

| Variable | Required | Description | Example |
|---|---|---|---|
| `DJANGO_SETTINGS_MODULE` | **Both** | Settings module to load. Compose sets it to `config.settings.production`. | `config.settings.development` |
| `SECRET_KEY` | **Prod** | Django cryptographic key. Dev falls back to an insecure placeholder. Generate: `python -c "from django.core.management.utils import get_random_secret_key as g; print(g())"`. | 50+ random chars |
| `ALLOWED_HOSTS` | **Prod** | Comma-separated accepted host headers. Dev defaults to localhost. | `app.okroot.co` |
| `DATABASE_URL` | **Prod** | PostgreSQL URL. Omitted in dev → local SQLite at `db.sqlite3`. | `postgres://user:pass@host:5432/db` |
| `ANTHROPIC_API_KEY` | Scanner | Claude key from [console.anthropic.com](https://console.anthropic.com/settings/keys). Empty → scanner returns graceful `unknown`. | `sk-ant-...` |
| `CLOUDINARY_URL` | Images | Combined Cloudinary URL (`cloudinary://key:secret@cloud`). Image uploads no-op without it. | `cloudinary://...` |
| `CORS_ALLOWED_ORIGINS` | **Prod** | Comma-separated frontend origins (no spaces). Dev allows all. Add `capacitor://localhost` and `https://localhost` for the native app. | `https://app.okroot.co,capacitor://localhost,https://localhost` |
| `GOOGLE_NATIVE_CLIENT_IDS` | Optional | Extra Google client IDs (iOS/Android) accepted as ID token audience, besides `GOOGLE_CLIENT_ID`. | `123-ios.apps.googleusercontent.com` |
| `APPLE_CLIENT_IDS` | Apple login | Accepted Sign in with Apple audiences (iOS bundle ID). Empty disables `/api/auth/apple/`. | `co.okroot.app` |
| `APPLE_KEY_ID` / `APPLE_PRIVATE_KEY` | Account deletion | Sign in with Apple key (.p8) used to revoke the Apple grant when an account is purged. Empty skips the revoke (logged). | `ABC123DEFG` / `-----BEGIN PRIVATE KEY-----\n...` |
| `ACCOUNT_DELETION_GRACE_DAYS` | Account deletion | Days between a deletion request and the purge. | `30` |
| `NATIVE_APP_ID` / `APPLE_TEAM_ID` / `ANDROID_SHA256_CERT_FINGERPRINTS` | App links | Values for `/.well-known/apple-app-site-association` and `/.well-known/assetlinks.json`; each answers 404 until set. | `co.okroot.app` / `ABCDE12345` / `AA:BB:...` |
| `EMAIL_BACKEND` / `EMAIL_HOST` / `EMAIL_PORT` / `EMAIL_HOST_USER` / `EMAIL_HOST_PASSWORD` / `EMAIL_USE_TLS` / `DEFAULT_FROM_EMAIL` | Prod email | SMTP config for password-reset / email-confirmation mail. Defaults to the console backend in dev. | SendGrid SMTP |
| `FRONTEND_PASSWORD_RESET_URL` / `FRONTEND_EMAIL_CONFIRM_URL` | Optional | Frontend pages auth emails link to. Development defaults to `http://app.okroot.localhost:5175/...`; configure the production app URLs in `.env`. | `https://app.okroot.co/reset-password` |
| `EMAIL_CONFIRMATION_TIMEOUT` | Optional | Email-confirmation link lifetime, seconds (default 24h). | `86400` |
| `CONTENT_SECURITY_POLICY` | Optional | CSP header value (must allow Cloudinary `img-src`). Empty disables the header. | see `.env.example` |
| `STRIPE_SECRET_KEY` / `STRIPE_WEBHOOK_SECRET` | Payments | Stripe secret key + webhook signing secret. | `sk_live_...` / `whsec_...` |
| `PRO_PRICE_USD` | Optional | Pro plan price in USD. Default `$4.99`. | `4.99` |
| `PAYMENTS_SUCCESS_URL` / `PAYMENTS_CANCEL_URL` | Optional | Hosted-checkout return URLs. | `https://app.okroot.co/payments/...` |
| `SECURE_SSL_REDIRECT` | Optional (prod) | Force HTTPS redirect. Defaults `True`; set `False` only behind a proxy that redirects itself. | `True` |
| `FRONT_IMAGE_DIGEST` / `API_IMAGE_DIGEST` | **Prod** | Immutable GHCR digests of `okroot-web` and `okroot-api` consumed by Compose. Tags are not accepted. | `sha256:<64 hex>` |

## API reference

All endpoints are prefixed with `/api/`. Authenticated endpoints require:

```
Authorization: Bearer <access_token>
```

Successful responses use the envelope `{"data": ..., "message": "..."}`; errors use `{"error": "...", "detail": "..."}` with an appropriate status. Interactive docs are auto-generated and staff only (Swagger UI at `/api/docs/`, ReDoc at `/api/redoc/`, raw schema at `/api/schema/`). The full request/response contract lives in [api/docs/API.md](api/docs/API.md).

### Auth, `/api/auth/`

| Method | Path | Auth | Description |
|--------|------|:----:|-------------|
| `POST` | `/api/auth/register/` | No | Register; returns access + refresh tokens |
| `POST` | `/api/auth/login/` | No | Login; returns access + refresh tokens |
| `POST` | `/api/auth/google/` | No | Verify a Google ID token; login or register and return access + refresh tokens |
| `POST` | `/api/auth/apple/` | No | Verify a Sign in with Apple identity token + nonce; login or register and return access + refresh tokens |
| `POST` | `/api/auth/refresh/` | No | Rotate refresh token (old one blacklisted) |
| `POST` | `/api/auth/logout/` | Yes | Blacklist a refresh token |
| `POST` | `/api/auth/password-reset/` | No | Request a password-reset email |
| `POST` | `/api/auth/password-reset-confirm/` | No | Set a new password from the emailed token |
| `POST` | `/api/auth/confirm-email/` | No | Confirm email from the emailed token |
| `POST` | `/api/auth/resend-confirmation/` | Yes | Send the confirmation email again (5 per hour) |
| `GET` | `/api/auth/me/` | Yes | Return the authenticated user (includes `has_password`) |
| `POST` | `/api/auth/set-password/` | Yes | Set the first password of a Google/Apple account (409 if one exists) |
| `POST` | `/api/auth/delete-account/` | Yes | Confirm with the password and schedule the account for deletion after the grace period (202) |
| `PATCH` | `/api/auth/profile/` | Yes | Update profile fields |
| `POST` | `/api/auth/onboarding/` | Yes | Complete onboarding (computes TDEE + calorie target) |
| `GET` `POST` | `/api/auth/triggers/` | Yes | List / create personal ingredient triggers |
| `DELETE` | `/api/auth/triggers/{id}/` | Yes | Remove a trigger |

`register`, `login`, `google`, and `refresh` are public; everything else requires auth. Password login is protected by `django-axes` (lockout after 5 failures in 10 min per IP).

### Scanner, `/api/scanner/`

| Method | Path | Auth | Limits | Description |
|--------|------|:----:|--------|-------------|
| `POST` | `/api/scanner/analyze/` | Yes | **30 scans/month** (free) | Analyze a food-label image; returns a condition-aware verdict |
| `GET` | `/api/scanner/history/` | Yes |, | Paginated scan history (10/page) |
| `GET` | `/api/scanner/history/{id}/` | Yes |, | Scan entry detail (owner only) |
| `DELETE` | `/api/scanner/history/{id}/` | Yes |, | Delete a scan entry (owner only) |
| `GET` | `/api/scanner/avoid/` | Yes (Pro) |, | Paginated foods to avoid, with verdict filter, search and totals |

When the free monthly cap is reached, `analyze` returns `429` with the limit and an upsell message. Pro users are unlimited. Each `analyze` call accepts an optional `idempotency_key` (UUID) for offline-safe retries.

### Diary, `/api/diary/`

| Method | Path | Auth | Description |
|--------|------|:----:|-------------|
| `GET` `POST` | `/api/diary/` · `/api/diary/day/` | Yes | Get / upsert a day's log |
| `POST` | `/api/diary/entries/` | Yes | Add a meal entry (supports `idempotency_key`) |
| `GET` `PATCH` `DELETE` | `/api/diary/entries/{id}/` | Yes | Meal entry detail |
| `GET` `POST` | `/api/diary/health/` | Yes | Get / upsert today's health log |
| `GET` | `/api/diary/health/week/` | Yes | Last 7 days of health logs |
| `GET` | `/api/diary/week/` | Yes | Rolling week macro summary |

### Recipes, `/api/recipes/`

| Method | Path | Auth | Description |
|--------|------|:----:|-------------|
| `GET` | `/api/recipes/` | Yes | List recipes (auto-filtered by conditions) |
| `GET` | `/api/recipes/recommend/` | Yes | Recommended recipes |
| `GET` | `/api/recipes/{id}/` | Yes | Recipe detail |
| `POST` `DELETE` | `/api/recipes/{id}/favorite/` | Yes | Toggle favorite (supports `idempotency_key`) |
| `GET` | `/api/recipes/shopping-list/` | Yes | Aggregated shopping list from favorites |
| `GET` `POST` | `/api/recipes/shopping-list/items/` | Yes | List / add persistent shopping-list items |
| `PATCH` `DELETE` | `/api/recipes/shopping-list/items/{id}/` | Yes | Update / remove an item |

### Insights, `/api/insights/`

| Method | Path | Auth | Description |
|--------|------|:----:|-------------|
| `GET` | `/api/insights/weekly/` | Yes | Weekly nutrition summary |
| `GET` | `/api/insights/streak/` | Yes | Current logging streak |
| `GET` | `/api/insights/glycemic/` | Yes | Glycemic classification |
| `GET` `POST` | `/api/insights/water/` | Yes | Read / log water intake |
| `GET` | `/api/insights/shopping-list/` | Yes | Insights shopping list |

### Market, `/api/market/`

| Method | Path | Auth | Description |
|--------|------|:----:|-------------|
| `GET` | `/api/market/` | Yes (Pro) | Current weekly market |
| `POST` | `/api/market/regenerate/` | Yes (Pro) | Regenerate the weekly market |
| `GET` | `/api/market/base/` | Yes (Pro) | Base-food catalog |
| `POST` | `/api/market/items/` | Yes (Pro) | Add a market item |
| `PUT` `PATCH` `DELETE` | `/api/market/items/{id}/` | Yes (Pro) | Update / remove a market item |

### Payments, `/api/payments/`

| Method | Path | Auth | Description |
|--------|------|:----:|-------------|
| `POST` | `/api/payments/checkout/stripe/` | Yes | Create a Stripe hosted-checkout session |
| `POST` | `/api/payments/webhook/stripe/` | No (HMAC) | Stripe webhook (signature-verified) |
| `GET` | `/api/payments/subscription/` | Yes | Current plan + monthly scan quota snapshot |
| `POST` | `/api/payments/subscription/cancel/` | Yes | Stop the renewal; Pro lasts until the period ends |
| `POST` | `/api/payments/subscription/resume/` | Yes | Undo a cancellation before the period ends |

Webhooks are unauthenticated but verify the provider's HMAC signature and are idempotent by external subscription/payment id (a redelivery never grants a second period). The Stripe endpoint handles `checkout.session.completed` (activation), `invoice.paid` (monthly renewal: the period is set to the one Stripe billed, and only ever moves forward) and `customer.subscription.updated` / `customer.subscription.deleted` (cancellations). A failed event answers 500 so Stripe retries it.

### Sync, `/api/sync/`

| Method | Path | Auth | Description |
|--------|------|:----:|-------------|
| `POST` | `/api/sync/batch/` | Yes | Drain buffered offline changes (idempotent) |

Each operation carries an `idempotency_key`; the service returns the existing row on a replay and reports per-op failures in `failed[]` without aborting the batch.

### Docs & admin

| Method | Path | Auth | Description |
|--------|------|:----:|-------------|
| `GET` | `/api/health/` | No | Liveness probe for deploys and container healthchecks (no DB, not throttled) |
| `GET` | `/api/schema/` | Staff | OpenAPI 3 schema (YAML) |
| `GET` | `/api/docs/` | Staff | Swagger UI |
| `GET` | `/api/redoc/` | Staff | ReDoc |
| `*` | `/admin/` | Staff | Django admin |

## Database

Each app owns its models; all use `BigAutoField` PKs and `USE_TZ=True`. Email is the user identifier (`AUTH_USER_MODEL = "users.User"`, no `username`).

| App | Models | Notes |
|---|---|---|
| `users` | `User`, `UserTrigger`, `SocialAccount` | Custom email user (conditions, fit goal, TDEE/calorie targets, `is_pro`, `is_email_verified`, onboarding, `deletion_requested_at`). `UserTrigger` = personal ingredient overrides for the scanner. `SocialAccount` = external identity (`provider`, `subject`) plus the encrypted Apple refresh token used for revocation. |
| `scanner` | `ScanEntry` | One analyzed label: `verdict`, `risk_level`, `brand`, `macros` (JSON), `unreadable_reason`, `hidden_ingredients`, `suggested_complements`, `idempotency_key`. |
| `diary` | `DayLog`, `MealEntry`, `DailyHealthLog` | Per-day food log + meal rows (with macros + `idempotency_key`) + daily symptom/water/sleep log. |
| `recipes` | `Recipe`, `RecipeFavorite`, `ShoppingListItem` | Curated recipes (condition flags, ingredients), favorites (`idempotency_key`), persistent shopping items. |
| `insights` | `WaterLog` | Per-day water intake; weekly/streak/glycemic are computed on the fly. |
| `market` | `BaseFood`, `WeeklyMarket`, `MarketItem` | Base-food catalog → generated weekly market → editable per-user items. |
| `payments` | `Subscription` | Plan/status, provider + external id (webhook dedupe), `scans_used` + `scans_period_start` (monthly quota). |
| `sync` | `PendingOperation` | Audit log of batch sync ops (`status = synced \| failed`), one row per `idempotency_key`. No payload stored. |

**Offline-first idempotency.** `ScanEntry`, `MealEntry`, and `RecipeFavorite` each carry a unique nullable `idempotency_key` (UUID, immutable once set) and `synced_at`. Online posts leave both `NULL`; sync'd rows are stamped on creation. The dedupe check lives in each app's `services.py`.

## Testing

The suite covers every app's models, services, and views. The Anthropic API and both payment providers are mocked, so tests run offline and deterministically.

### Run all tests

```bash
make test
```

The suite runs in the `dev` image against the Compose PostgreSQL service, as CI does. Expected: **719 tests passing**.

### Run one app or layer

```bash
make test APPS=apps.scanner
make test APPS=apps.payments.tests.test_services
```

### What's covered

| App | Tests | Focus |
|---|---|---|
| `users` | 184 | Register/login/Google/Apple/refresh/logout, password reset, email confirmation, profile, onboarding + TDEE, triggers, set password, account deletion + purge, app-link files, security headers, axes lockout, API docs access + health endpoint |
| `recipes` | 114 | Library filtering by condition, recommendations, favorites, shopping list + items, local-ingredient availability, seed data |
| `diary` | 80 | Day log upsert, meal entries + macros, daily health log, week summary |
| `scanner` | 90 | Layered verdicts, brand/macros parsing, unreadable reasons, monthly quota (reserve/refund/idempotency), complements |
| `payments` | 76 | Subscription state, scan-quota reserve/refund/reset, Stripe checkout, signed webhooks, Stripe renewals, expiry downgrade |
| `insights` | 47 | Weekly summary, streak, glycemic classification, water tracker |
| `sync` | 58 | Batch idempotency, per-op failure isolation, shopping ops |
| `market` | 21 | Weekly market generation, base catalog, item CRUD |
| `commercial` | 31 | Internal API for Lúmina OS: service assertions (kid, aud, iss, jti replay), access log, accounts, outbox events, purge tombstones, activity, contract checksum |
| `catalog` | 18 | Catalog seed (no prices), public reads with ETag, internal editing and scopes, contract checksum and parameters |

### Lint & format

```bash
make lint        # ruff check
make format      # ruff format
make lint-fix    # ruff check --fix
```

Configuration lives in `pyproject.toml` (`[tool.ruff]`). Migrations are excluded; test files disable `flake8-bugbear` (`B`).

## Development

### Project structure

```
okroot/
├── api/                    # The api component: the Django project
│   ├── apps/
│   │   ├── users/        # Custom email user, JWT auth, profile, onboarding, triggers
│   │   ├── scanner/      # Anthropic food-label analysis + verdicts + monthly quota
│   │   ├── diary/        # DayLog, MealEntry, DailyHealthLog, week summary
│   │   ├── recipes/      # Curated library, favorites, shopping list, availability
│   │   ├── insights/     # Weekly summary, streak, glycemic, water
│   │   ├── market/       # Weekly market from a base-food catalog
│   │   ├── payments/     # Subscriptions, Stripe, webhooks, quota
│   │   ├── sync/         # Offline-first batch sync + idempotency audit log
│   │   ├── catalog/      # Product catalog: public read + Lúmina OS editing
│   │   └── commercial/   # Internal API for Lúmina OS: accounts, events, activity
│   ├── contract/         # Shared Lúmina W contracts, vendored with checksums
│   ├── config/
│   │   ├── settings/     # base.py, development.py, production.py
│   │   ├── middleware.py # ContentSecurityPolicyMiddleware
│   │   ├── urls.py       # OKroot router (mounts apps + OpenAPI views)
│   │   └── wsgi.py
│   ├── docs/
│   │   ├── API.md        # Full public endpoint contract
│   │   └── roadmap.md    # Pending work on this repository
│   ├── Dockerfile        # Stages deps/dev/build/runtime; built from the repo root
│   ├── CHANGELOG.md      # api releases, written by the release workflow
│   ├── manage.py
│   ├── openapi.yaml      # Generated OpenAPI 3 schema
│   ├── pyproject.toml    # Dependencies, Ruff and project config; api version
│   └── uv.lock           # Hashed lockfile; `make lock` refreshes it
├── web/                  # The web component: React + Vite PWA and Capacitor app (see web/README.md)
├── ui/                   # @okroot/ui: tokens, brand files, fonts, Tailwind theme and components (see ui/README.md)
├── page/                 # The landing page (Astro), deployed by Vercel (see page/README.md)
├── docs/                 # Public customer docs site, Astro (publication pending, see docs/roadmap.md)
├── deploy/               # Everything the VPS runs
│   ├── DEPLOYMENT.md     # VPS setup, operations and rollback runbook
│   ├── deploy.sh         # Pull-only VPS deployment entry point (--dry-run checks only)
│   ├── docker-compose.prod.yml   # PostgreSQL, API, frontend and reverse proxy
│   ├── docker-compose.local.yml  # The production images locally, behind nginx
│   ├── nginx/            # Reverse proxy configuration
│   ├── *.sh              # Backup, restore, cron, digest and validation scripts
│   └── tests/            # Tests of the deploy scripts
├── .env.example
├── CLAUDE.md             # Architecture + conventions for AI assistants
├── AGENTS.md             # Quick reference for AI agents
├── compose.yml           # Local dev: api (dev stage) + PostgreSQL 16
├── Makefile              # Every local command, run in Docker
├── package.json          # pnpm workspace root: the standard monorepo commands
├── pnpm-workspace.yaml   # Workspace packages: api, web, ui and page
├── turbo.json            # Turborepo tasks
├── lefthook.yml          # Git hooks: ruff format and commitlint
└── scripts/              # help, local-only guard and the api container wrapper
```

### Per-app layout (mandatory)

Every app in `apps/` follows the same shape:

- `models.py`, models and DB logic
- `services.py`, **all** business logic (ORM-heavy queries, Anthropic calls, idempotency)
- `views.py`, orchestration only: call a service, return a `Response`
- `serializers.py`, validation and serialization
- `urls.py`, app routes
- `admin.py`, admin registration
- `tests/`, `test_models.py`, `test_services.py`, `test_views.py`

**Hard rule:** views contain no business logic, never call the Anthropic API directly, and never make complex ORM queries, all of that lives in `services.py`.

### Adding a new app

1. `python manage.py startapp <name>` inside `apps/` (move it under `apps/<name>/` if needed).
2. Create `tests/` with `__init__.py`.
3. Register `"apps.<name>"` in `config/settings/base.py`.
4. Create `apps/<name>/urls.py` and include it from `config/urls.py` under `/api/<name>/`.

See [CLAUDE.md](CLAUDE.md) for the full conventions (response envelope, auth defaults, migration rules, naming).

## Deployment

Staging and production run as isolated Compose projects on the same Hostinger
VPS. Host Nginx terminates TLS for `stg.okroot.co` and `app.okroot.co`, then
proxies to loopback ports 8081 and 8080. Both application images are built,
scanned, and published by GitHub Actions. `deploy/deploy.sh` only pulls immutable GHCR
digests, backs up PostgreSQL, applies migrations, and checks `/api/health/`.

### Steps

1. Point `stg.okroot.co` and `app.okroot.co` to the VPS and install the prerequisites.
2. Create separate `stg` and `main` checkouts, `.env` files, Compose project names, databases, volumes, and backup directories.
3. Configure host Nginx and TLS for both domains.
4. Configure the repository variables and secrets in both repositories (see `deploy/DEPLOYMENT.md`).
5. Deploy staging first, verify it, then deploy production and install production maintenance cron.
6. Register payment webhooks at `/api/payments/webhook/stripe/` (events `checkout.session.completed`, `invoice.paid`, `customer.subscription.updated` and `customer.subscription.deleted`).

The complete first-deploy, verification, rollback and maintenance runbook is in
[`deploy/DEPLOYMENT.md`](deploy/DEPLOYMENT.md).

### Test the production build locally

```bash
DJANGO_SETTINGS_MODULE=config.settings.production \
  SECRET_KEY=... ALLOWED_HOSTS=localhost DATABASE_URL=... \
  CORS_ALLOWED_ORIGINS=http://app.okroot.localhost:5175 \
  python manage.py check --deploy
```

## Roadmap / Pendientes

Pending work lives in [api/docs/roadmap.md](api/docs/roadmap.md).

## License

**Proprietary, © 2026 Lúmina W S.A.S. All rights reserved.**

OKroot is **not** open source. It is proprietary software owned by Lúmina W S.A.S and licensed to end users on a subscription basis. No permission is granted to copy, modify, redistribute, sublicense, or contribute to this codebase without explicit written authorization from Lúmina W S.A.S. See the [LICENSE](./LICENSE) file for the full notice.

## Contact

![Footer banner](assets/banner-footer.png)

<h3 align="left">
  <img src="assets/logo-w.png" width="48px" valign="middle" alt="Lúmina W">
  Valentina Ramírez • Lúmina W
</h3>

> Thanks for getting here. Let's build great things.

[![LinkedIn](https://img.shields.io/badge/LinkedIn-wavival-407bff?style=for-the-badge&logo=linkedin&logoColor=white)](https://www.linkedin.com/in/wavival)
[![Instagram](https://img.shields.io/badge/Instagram-@wavival-407bff?style=for-the-badge&logo=instagram&logoColor=white)](https://www.instagram.com/wavival)
[![Email](https://img.shields.io/badge/Email-wavival.dev@luminaw.co-407bff?style=for-the-badge&logo=gmail&logoColor=white)](mailto:wavival.dev@luminaw.co)
