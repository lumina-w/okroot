# API Reference — OKroot Backend

Base URL: `https://app.okroot.co/api`

## Authentication

All endpoints require a JWT Bearer token unless marked **Public**.

```
Authorization: Bearer <access_token>
```

**Token lifetimes:** Access = 60 min, Refresh = 7 days (rotating, blacklisted after rotation).

**Error responses** follow a consistent envelope:

```json
{"error": "...", "detail": "..."}
```

DRF returns **403** (not 401) when the token is missing or invalid, to avoid leaking endpoint existence.

---

## Auth — `/api/auth/`

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| POST | `/register/` | Public | Register. Returns `{access, refresh, user}`, also when the confirmation email could not be sent |
| POST | `/confirm-email/` | Public | Confirm email with `{uid, token}` |
| POST | `/resend-confirmation/` | Yes | Send the confirmation link again. Empty body. 200 `{sent}` (`false` when the email is already verified); 502 if the email could not be sent; 429 past 5 confirmation emails per hour |
| POST | `/login/` | Public | Login. Returns `{access, refresh, user, account_reactivated}` (`account_reactivated` is true when the sign-in cancelled a pending deletion; Google and Apple return it too) |
| POST | `/google/` | Public | Verify `{credential}` from Google (web or native client) and return `{access, refresh, user}` |
| POST | `/apple/` | Public | Verify `{identity_token, nonce, name?, authorization_code?}` from Sign in with Apple and return `{access, refresh, user}`. `authorization_code` is exchanged for an Apple refresh token (stored encrypted) so the grant can be revoked when the account is deleted. `nonce` is the raw nonce the client generated; the token must carry it or its SHA-256 hex. Users are matched by Apple `sub`, then by verified email on first sign-in. |
| POST | `/refresh/` | Public | Refresh access token. Body: `{refresh}` |
| POST | `/logout/` | Yes | Blacklist refresh token. Body: `{refresh}` |
| POST | `/password-reset/` | Public | Request reset email. Body: `{email}`. Same 200 whether or not the account exists or the email could be sent |
| POST | `/password-reset-confirm/` | Public | Apply reset. Body: `{uid, token, new_password}` |
| GET | `/me/` | Yes | Current user profile. `has_password` is false for Google/Apple accounts that have not set one. `macro_targets` is `{protein_g, carbs_g, fat_g}` (daily grams), or `null` without a weight or a calorie target; every response that returns the user carries it |
| POST | `/set-password/` | Yes | First password for a Google/Apple account. Body: `{password}`. 409 if the account already has one |
| POST | `/delete-account/` | Yes | Schedule deletion. Body: `{password}`. 202 `{deletion_scheduled_for}`; 403 wrong password; 503 if the Stripe renewal could not be cancelled. Ends every session; signing in again before the date cancels it |
| PATCH | `/profile/` | Yes | Update profile (recalculates TDEE if needed). A new `email` resets `is_email_verified` to `false` and sends a confirmation to the new address; the update succeeds even if that email fails, and past 5 confirmation emails per hour none is sent |
| POST | `/onboarding/` | Yes | Complete nutritional onboarding |
| GET | `/triggers/` | Yes | List user triggers |
| POST | `/triggers/` | Yes | Create trigger. Body: `{ingredient_name, condition, notes?}` |
| DELETE | `/triggers/<pk>/` | Yes | Delete trigger |

---

## Scanner — `/api/scanner/`

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| POST | `/analyze/` | Yes | Analyze food-label image. Body: `{image_base64, media_type?, idempotency_key?}` |
| GET | `/history/` | Yes | Paginated scan history (10/page) |
| GET | `/history/<pk>/` | Yes | Scan entry detail |
| DELETE | `/history/<pk>/` | Yes | Delete scan entry |
| GET | `/avoid/` | Pro | Scans with a `no` or `caution` verdict, paginated like `/history/`. `?verdict=no\|caution` (400 on any other), `?search=` (product, brand, hidden ingredients, conditions), `?page=`. Adds `counts: {all, no, caution}`, which ignore the filter and the search |

**Pro only:** a free account gets 403 `{error, detail, code: "pro_required"}`. The same body answers every `/api/market/` route.

**Quota:** Free = 30 scans per calendar month (UTC), Pro = unlimited. Returns 429 `{error, detail}` when exceeded.

**Rate limit:** `/analyze/` also allows 60 requests per hour per user, Pro included. Past it, the 429 body has only `detail`.

---

## Diary — `/api/diary/`

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| GET | `/` | Yes | DayLog for `?date=` (default: today) |
| POST | `/` | Yes | Add meal to day + return updated day log |
| GET | `/day/` | Yes | Alias of `GET /` |
| POST | `/entries/` | Yes | Create meal entry (returns entry only) |
| GET | `/entries/<pk>/` | Yes | Meal entry detail |
| PATCH | `/entries/<pk>/` | Yes | Update meal entry (partial) |
| DELETE | `/entries/<pk>/` | Yes | Delete meal entry |
| GET | `/week/` | Yes | Last 7 days summary |
| GET | `/health/` | Yes | DailyHealthLog for `?date=` |
| POST | `/health/` | Yes | Create/update health log |
| GET | `/health/week/` | Yes | Last 7 days health logs (+avg_glucose for diabetics) |

**meal_type values:** `breakfast`, `lunch`, `dinner`, `snack`

---

## Recipes — `/api/recipes/`

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| GET | `/` | Yes | Paginated recipes (12/page), filtered by user conditions |
| GET | `/recommend/` | Yes | Top recommendations. Query: `?restrictions=&macros=&difficulty=&meal_type=&limit=` |
| GET | `/<pk>/` | Yes | Recipe detail |
| POST | `/<pk>/favorite/` | Yes | Add to favorites (idempotent) |
| DELETE | `/<pk>/favorite/` | Yes | Remove from favorites |
| GET | `/shopping-list/` | Yes | Generated shopping list from favorites + diary |
| GET | `/shopping-list/items/` | Yes | Persisted shopping list items |
| POST | `/shopping-list/items/` | Yes | Create item (requires `idempotency_key`) |
| PATCH | `/shopping-list/items/<pk>/` | Yes | Update item (partial) |
| DELETE | `/shopping-list/items/<pk>/` | Yes | Delete item (idempotent) |

**Filter params for `GET /`:** `meal_type`, `min_protein`, `max_prep`, `difficulty`, `bajo_ig`, `favorites`, `local_only`

**Recommend restrictions:** `sin_tacc`, `sin_lactosa`, `sin_azucar`, `bajo_ig`
**Recommend macros:** `high_protein`, `low_carb`, `high_fiber`

---

## Insights — `/api/insights/`

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| GET | `/weekly/` | Yes | Weekly nutrition summary. `days_on_target_calories` and `days_on_target_protein` compare with the user's own targets (85% and 80% of them) and are `null` when the user has no target |
| GET | `/streak/` | Yes | Current and longest logging streak |
| GET | `/glycemic/` | Yes | Weekly glycemic load (**diabetics only** — 403 otherwise) |
| GET | `/water/` | Yes | Today's water log |
| PATCH | `/water/` | Yes | Update water log. Body: `{glasses}` (max 8) |
| GET | `/shopping-list/` | Yes | Shopping list from favorite recipes |

---

## Market — `/api/market/`

Pro only: a free account gets 403 with `code: "pro_required"`. A downgrade
deletes nothing; the lists are back when the account is Pro again.

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| GET | `/` | Pro | Weekly market (auto-generates if missing) |
| POST | `/regenerate/` | Pro | Force regenerate. Body: `{force?: bool}` |
| GET | `/base/` | Pro | Base food catalog (filtered by user conditions) |
| POST | `/items/` | Pro | Add custom item. Body: `{name, quantity, unit?, ...}` |
| PUT | `/items/<pk>/` | Pro | Update item (full) |
| PATCH | `/items/<pk>/` | Pro | Update item (partial) |
| DELETE | `/items/<pk>/` | Pro | Delete item |

---

## Payments — `/api/payments/`

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| POST | `/checkout/stripe/` | Yes | Create Stripe Pro checkout. Body: `{plan: "pro"}`. 409 when the account is already Pro |
| POST | `/webhook/stripe/` | Public | Stripe webhook (signing-secret verified). Handles `checkout.session.completed` (activate Pro), `invoice.paid` (renew to the billed period) and `customer.subscription.updated` / `.deleted` (mirror a cancellation). Other types answer 200; a processing failure answers 500 so Stripe retries |
| GET | `/subscription/` | Yes | Current plan + scan quota. `cancel_at_period_end`: Pro will not renew. `can_manage`: the two endpoints below apply (active Pro billed by Stripe) |
| POST | `/subscription/cancel/` | Yes | Stop the renewal; Pro stays until `period_end`. No body, returns the same payload as `/subscription/`. 409 when `can_manage` is false, 502 when Stripe fails. Safe to repeat |
| POST | `/subscription/resume/` | Yes | Undo the cancellation before `period_end`. Same responses |

---

## Sync — `/api/sync/`

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| POST | `/batch/` | Yes | Drain offline queue (max 100 ops, idempotent, FIFO) |

**Body:**
```json
{
  "operations": [
    {"type": "scan|meal|favorite|shopping|health|market", "endpoint": "...", "payload": {...}, "idempotency_key": "uuid"}
  ]
}
```

**Response:**
```json
{
  "data": {
    "synced": [{"index": 0, "idempotency_key": "...", "type": "...", "result": {...}}],
    "failed": [{"index": 1, "idempotency_key": "...", "error": "..."}]
  },
  "message": "..."
}
```

`result` is the serialized entity, or `{"deleted": true, "id": ...}` after a
delete.

**Payloads by type:**

| Type | `op` | Payload |
|------|------|---------|
| `scan` | none | Body of `POST /scanner/analyze/` |
| `meal` | `create` (default) | Body of `POST /diary/entries/`. The operation's `idempotency_key` becomes the entry's |
| `meal` | `update`, `delete` | `backend_id` and/or `entry_idempotency_key` (the key the entry was created with), plus the fields to change |
| `favorite` | `add` (default), `remove` | `recipe_id` |
| `shopping` | `create`, `update`, `delete` | Item fields plus `idempotency_key` (the item's own) and/or `backend_id` |
| `health` | none | `date` (required), `skin_status`, `glucose_mg_dl`, `energy_level`, `notes`. Saved by date: absent fields keep their value, `null` clears |
| `market` | `update`, `delete` | `backend_id`, plus `is_purchased`, `name`, `quantity`, `unit`. Pro only: on a free account the operation goes to `failed`. Creating an item needs a connection |

**Rules:**

- Every operation needs its own `idempotency_key`. Reusing the key of a synced
  operation never applies anything again: it returns the entity as it is now, or
  the `deleted` form if it no longer exists. A failed operation can be retried
  with the same key.
- Operations run in order, so an update or delete can follow the create of the
  same meal in one batch through `entry_idempotency_key`.
- Lookups are limited to the user's own rows; another user's id counts as
  missing. Updating a missing row fails, deleting or removing it succeeds.
- An invalid operation goes to `failed` and the rest continue. The batch itself
  answers 400 only when its envelope is invalid (unknown `type`, `payload` that
  is not an object, invalid `idempotency_key`, no operations or more than 100).

---

## Product catalog: `/api/v1/public/`

Public, no login, `Cache-Control` and `ETag` (answers `304` to
`If-None-Match`). Contract: `contract/catalog/v1/openapi.yaml`, shared with
Mikairo and TerraCore except `PublicParameters`. Bodies follow the contract,
not this API's `{"data","message"}` envelope. `?lang=es|en` picks one locale.

- `GET product`, `GET features`, `GET features/<code>`, `GET plans`,
  `GET plans/<code>`, `GET faqs`, `GET faqs/<code>`, `GET parameters`

`python manage.py seed_catalog` creates the missing records: Pro is active at
`PRO_PRICE_USD` a month, the amount Stripe charges. An existing record is left
as it is. `--sync` rewrites every seeded feature, plan (status, prices and
feature links included) and FAQ, so edits made to them from Lúmina OS are lost;
the product profile and records with other codes stay.

## Internal API for Lúmina OS: `/internal/`

Two namespaces, each off unless its setting is on:

- `/internal/commercial/v1/` (`INTERNAL_COMMERCIAL_API_ENABLED`), contract
  `contract/internal-commercial/v1/openapi.yaml`: `meta`, `health`, `profile`,
  `accounts`, `accounts/<id>`, `events`, `activity/daily`. `plans`,
  `subscriptions` and `payments` answer `404 capability_not_supported`: OKroot
  keeps no local payment records (Stripe holds them; roadmap 7.4).
- `/internal/catalog/v1/` (`INTERNAL_CATALOG_API_ENABLED`), contract
  `contract/catalog/v1/openapi.yaml`: read and edit the catalog
  (`catalog:read`, `catalog:write`), with idempotency keys and a change log.

Authentication, both namespaces:

1. Network: with `INTERNAL_COMMERCIAL_EDGE=private-network` only a request
   carrying `X-OKroot-Internal-Hop: 1`, set by the private edge listener, gets
   through; with `cloudflare-access` the Access JWT is checked against
   `CF_ACCESS_AUD`. The public nginx answers 404 for `/internal/`. The private
   listener is not deployed yet.
2. Service assertion: `Authorization: Bearer <JWT>` signed with EdDSA or ES256
   by a key in `INTERNAL_COMMERCIAL_PUBLIC_KEYS` (by `kid`), `aud` =
   `INTERNAL_COMMERCIAL_AUDIENCE`, `iss` = `INTERNAL_COMMERCIAL_ISSUER`, at most
   60 s of life, single-use `jti` (replays get 401), scopes in `scope`.

Every request is logged in `InternalAccessLog` (key id, hashed `jti`, path,
status, latency, request id; never the token). A refused key still logs the
`kid` it presented, so a retired or leaked key shows up.
`python manage.py internal_api_report --hours 24` summarizes the log.

Accounts carry an opaque UUID (`commercial.AccountKey`), never `User.pk`,
email, name or health data. Status: `deleted` once deletion is requested,
`suspended` if inactive, else `active`. Plan: `pro` while a Pro subscription is
in force, else `free`. Events (`account.created`, `account.updated`,
`account.deleted`, `account.erased`) come from a transactional outbox; the
purge leaves a tombstone. Activity counts label scans, diary meals, health logs
and water logs per day (America/Bogota); `deploy/commercial-daily.sh` stores
yesterday and prunes old rows every night (00:45 COT).

**Consent gap:** OKroot records no consent for sharing account facts with
Lúmina OS (no privacy policy version or analytics consent on `User`), so every
account is served, pseudonymously. Mikairo filters by consent; OKroot cannot
until the owner defines that consent.

## Schema

OpenAPI schema available to staff accounts only (`is_staff`), with a JWT or a
Django admin session. Anonymous requests get 401 and non-staff users 403:

- `GET /api/schema/`: raw YAML
- `GET /api/docs/`: Swagger UI
- `GET /api/redoc/`: ReDoc

Routes under `/internal/` and `/api/v1/public/` are never included in the
schema: their contracts live in `contract/`.

Swagger UI and ReDoc assets are served by the backend itself, so the API reference
works under the production Content Security Policy without third-party CDN access.

## Health

- `GET /api/health/`: public liveness probe, returns
  `{"data": {"status": "ok"}, "message": "OK"}`. No database access and no
  throttling, so deploy scripts and container healthchecks can poll it.
