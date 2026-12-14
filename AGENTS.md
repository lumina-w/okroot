# AGENTS.md — OKroot Backend

Quick reference for AI agents (Codex, Claude Code, etc.) working in this
repo. For longer-form architectural notes, see `CLAUDE.md`. For the
public API contract, see `api/docs/API.md`.

## Lúmina W agent standard (mandatory)

Every agent (Claude Code, Codex, Cursor, Copilot or any other), on anyone's
machine or in CI, follows [`.agents/agent-standard.md`](.agents/agent-standard.md):
the Lúmina W agent standard (branches, commits, verification, collision
checks, PRs, merge limits, docs, developing inside the container). It is a
byte-for-byte copy of `docs/agent-standard.md` in
`lumina-w/engineering-standards` (`v0.16.1`): never edit it here; change it
there and recopy it. This file and `CLAUDE.md` add only what is specific to
this repo and win where they overlap.

## What this project is

OKroot is a nutrition PWA backend (Django 5 + DRF + PostgreSQL) for users
with celiac disease, diabetes, and/or lactose intolerance. This repo is the
okroot monorepo: the API in `api/`, the web app in `web/` (imported from
`lumina-w/okroot-front`, which has its own `web/AGENTS.md`) and the design
system `@okroot/ui` in `ui/` and the landing page in `page/` (imported from
`lumina-w/okroot-page`). `docs/` is reserved for the public customer docs
site (pending, see `docs/roadmap.md`). The codebase is
proprietary (see `LICENSE`) — not open source.

## Stack

- Python 3.12, Django 5.2, Django REST Framework 3.18
- PostgreSQL in prod; SQLite fallback in dev
- SimpleJWT (60 min access / 7 day rotating refresh, blacklist-on-rotate)
- google-auth for server-side Google ID-token verification
- Anthropic SDK for label scanning (`anthropic.Anthropic`)
- Cloudinary for image storage
- Stripe for subscription payments (hosted checkout + signed webhooks)
- WhiteNoise + Gunicorn behind Nginx on a Hostinger VPS; `DatabaseCache` for shared throttle counters
- django-axes (5 fails / 10 min IP lockout on `/api/auth/login/`)
- DRF throttling: 20/h anon, 200/h user
- Ruff for lint + format (no black / isort / flake8)

## Apps and their state

All apps live in `apps/` — never create one at the root.

| App        | What it does                                           | State |
| ---------- | ------------------------------------------------------ | ----- |
| `users`    | Custom user (email + Google login), JWT auth, TDEE, onboarding, UserTrigger | implemented |
| `scanner`  | Anthropic-powered food-label analysis (brand + macros + unreadable reasons), 30/month free-tier quota | implemented |
| `diary`    | DayLog + MealEntry (4 meal types) + DailyHealthLog + week summary | implemented |
| `recipes`  | Recipe library auto-filtered by user conditions, favorites, shopping list, seed command | implemented |
| `insights` | Weekly nutrition summary, streak, glycemic data (diabetic-gated), water log | implemented |
| `market`   | Weekly market generated from a base-food catalog, editable per-user items | implemented |
| `payments` | Subscriptions, Stripe checkout, signed webhooks, monthly scan quota, expiry downgrade | implemented |
| `sync`     | `POST /api/sync/batch/` offline-queue drain + `PendingOperation` audit log | implemented |

No "placeholder" apps remain. The "what's in my fridge" feature (Phase 2)
is not implemented; its placeholder tests were removed.

## Commands

The monorepo commands of the engineering standard run from the root through
pnpm (Node 24, `pnpm@11.10.0`): `pnpm run setup` once, `pnpm run help` for the
full list, `pnpm run check` for the same lint, format and test run as CI. Every
api script runs in the api container (`scripts/api-container.sh`), so the
workstation still needs no Python. The `make` targets below remain and do the
same work.

```bash
# Setup
make build                   # build the dev image (installs deps from uv.lock)
make lock                    # refresh uv.lock after editing pyproject.toml

# Run / migrate
make up                      # api (runserver) + PostgreSQL on http://api.okroot.localhost:8002
make migrate                 # apply migrations
make makemigrations          # generate migrations from model changes
make shell                   # shell_plus from django-extensions
make superuser               # createsuperuser

# Tests
make test                    # python manage.py test apps/ (APPS=apps.scanner for one app)

# Lint / format (Ruff)
make lint                    # ruff check .
make format                  # ruff format .
make lint-fix                # ruff check . --fix && ruff format .

# Recipes seed
python manage.py seed_recipes

# Subscriptions: downgrade expired Pro plans (VPS cron)
python manage.py expire_subscriptions
```

When debugging migrations: run `python manage.py makemigrations --dry-run`
before `makemigrations` and read the output. Don't blindly accept new
migrations — investigate drift.

## Architectural rules (do not violate)

- **Services own business logic.** Views are thin orchestrators that
  validate input via serializers, call a service, and wrap the result in
  the response envelope. Never put ORM queries beyond a single `.get` /
  `.filter` in a view.
- **Anthropic calls go in `services.py`.** Never in views, never in
  serializers, never in models. Same for the Stripe SDK
  clients (in `apps/payments/services.py`).
- **Response envelope.** Success: `{"data": ..., "message": "..."}`.
  Error: `{"error": "...", "detail": "..."}` with HTTP status. Apply this
  uniformly — the `insights` envelope migration in `08b010d` was a
  consequence of this rule being violated.
- **JWT lifetimes are fixed.** 60 min access / 7 day rotating refresh.
  Sync does not relax these. Do not externalise these without good
  reason — they're hardcoded in `config/settings/base.py` on purpose.
- **Idempotency in services, not views.** Every offline-capable POST
  accepts `idempotency_key` (UUID v4) and forwards it to the service.
  The service checks `(user, idempotency_key)` first.
- **Scan quota is atomic and lives in `apps/payments/services.py`.** The
  scanner reserves a scan (`reserve_scan_quota`, `select_for_update`)
  before the model call and refunds it (`refund_scan_quota`) if the call
  fails. Don't reintroduce a non-atomic check-then-increment.
- **TDEE only in `apps/users/utils.py`.** Call `calculate_tdee()` /
  `calculate_calorie_target()` — never inline the Mifflin-St Jeor
  formula anywhere else.
- **All endpoints require auth** unless explicitly public. Public:
  `register`, `login`, `google`, `refresh`, `password-reset`,
  `password-reset-confirm`, `confirm-email`, and the two payment webhooks
  (HMAC-authenticated, not JWT).
- **Errors from the Anthropic API never bubble as 500.** The scanner
  service returns a `ScanEntry` with `verdict=unknown` and a fallback
  message instead (and refunds the reserved scan).

## Files NOT to touch without an explicit instruction

- `api/apps/*/migrations/*.py` already committed: never edit. Generate a
  new migration if you need a schema change.
- `api/config/settings/production.py`: production hardening lives here. Do
  not lower SSL/HSTS settings, drop `SECURE_PROXY_SSL_HEADER`, or relax
  CORS without explicit ask.
- `deploy/docker-compose.prod.yml`, `api/Dockerfile`, and `deploy/nginx/nginx.prod.conf`
  are the authoritative staging and production deployment files. Images are
  built in CI; the VPS only pulls immutable GHCR digests. Host Nginx terminates
  TLS and proxies the isolated Compose projects on loopback ports.
- `deploy/DEPLOYMENT.md` is the staging and production setup, verification,
  rollback, and maintenance runbook.
- `CLAUDE.md` and `AGENTS.md` themselves — only update when the user
  asks for a doc pass or when architectural state genuinely changes.
- `.env` — never commit. `.env.example` is the canonical template.
- `db.sqlite3` — local dev artefact. Don't add it to git.
- `apps/users/models.py::User` — don't add fields without first reading
  `CLAUDE.md` and checking with the user.

## Prohibited patterns

- Business logic in views (complex queries, Anthropic/provider calls, manual aggregations)
- Direct `anthropic.Anthropic(...).messages.create(...)` calls outside
  `apps/scanner/services.py`
- Hardcoded system prompts in views — they live in
  `apps/scanner/services.build_system_prompt`
- Creating `.py` files at the project root other than `manage.py`
- Importing `from config.settings.production import *` from development or tests
- Touching `AUTH_USER_MODEL` after the initial migration
- Using `pip`, `pipenv` or `poetry`: the project uses `uv` (`pyproject.toml` + `uv.lock`), inside Docker
- Adding migrations to `.gitignore`
- Bypassing pre-commit / pre-push hooks with `--no-verify`
- Writing Markdown docs in any language other than English

## Conventions reminder

- **Models**: PascalCase singular (`ScanEntry`, `MealEntry`)
- **Serializers**: `ModelNameSerializer`, `ModelNameCreateSerializer` if input differs
- **Views**: `ModelNameListView`, `ModelNameDetailView`, `ModelNameViewSet`
- **URLs**: kebab-case (`/api/scanner/history/`)
- **Files**: snake_case
- **Constants**: UPPER_SNAKE_CASE at top of file or in `apps/appname/constants.py`

## When you're done

1. `make lint` and `make format` — both must exit 0
2. `make test` — **503 OK** is the current baseline
3. `python manage.py makemigrations --dry-run` — should report
   "No changes detected"
4. `python manage.py check --deploy` (with production settings) — no new
   warnings beyond the dummy-SECRET_KEY one
5. Commit with a descriptive message; never `--no-verify`
