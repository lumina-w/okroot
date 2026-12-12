# Roadmap

Pending work on this repository. Each item says what is missing and who it depends on; a closed item is deleted (its history stays in git and the pull requests).

## Contents

<!-- toc -->
- [Product work](#product-work)
- [Engineering standards adoption (audit 2026-12-07)](#engineering-standards-adoption-audit-2026-12-07)
  - [Repo settings and metadata](#repo-settings-and-metadata)
  - [1. Agent and git flow text](#1-agent-and-git-flow-text)
  - [2. Enforcement layers](#2-enforcement-layers)
  - [3. Path standard](#3-path-standard)
  - [4. Pull request flow into `dev`](#4-pull-request-flow-into-dev)
  - [5. Promotion and release](#5-promotion-and-release)
  - [6. Delivery](#6-delivery)
  - [7. Container dependencies](#7-container-dependencies)
  - [8. AI agents](#8-ai-agents)
  - [10. Environment](#10-environment)
  - [Documentation standard](#documentation-standard)
  - [Security testing](#security-testing)
  - [Design system](#design-system)
<!-- tocstop -->

## Product work

- [ ] **Adopt `@lumina-w/okroot-ui`**: `src/index.css` still declares its own `@theme` (`--color-primary`, `--color-ink`, `--root-*` aliases) and component styles read `var(--color-*)` directly. Import the library's `tokens.css`, `theme.css` and `fonts.css`, move every color, font and radius to the `--okroot-*` roles and the semantic Tailwind names (`ui/docs/tokens.md`), and drop the local theme. Its favicons and logo are already synced copies of the library's brand files.
- [ ] **Single source for recipes**: replace the local `src/content/recetas/*.md` files by consuming, at build time (`astro build`, `src/content.config.ts`), the public read-only endpoint of okroot-back, `GET /api/recipes/public/`. Depends on: that endpoint, which does not exist yet (also in okroot-back). Source: status #20.
  - Every recipe stays free of gluten, lactose and added sugar.
  - The landing groups recipes by type only (`Desayuno`, `Almuerzo`, `Cena`, `Snack`, `Postre`, `Bebida`), without filtering by condition; the app filters by the user's condition.
- [ ] **Single Pro price across back, app and landing**: currency and an annual plan; today only USD 4.99 monthly through Stripe in the API and the app. Also in okroot-back and okroot-front. Depends on: the owner (decision D2).
- [ ] **Central product catalog**: read OKroot's public prices, plans, limits and features at runtime from the central API, so changes show without redeploying. Define caching, expiry, recovery when the API is down, and a check that the offer matches the checkout; never publish features that are not available yet. Also in okroot-front. Depends on: the contract and the publishing flow, not defined yet.
- [ ] **English version of the landing** as a separate locale. Source: `CLAUDE.md`.
- [ ] **Final legal texts**: `src/pages/privacidad.astro`, `terminos.astro`, `habeas-data.astro` and `cookies.astro` are preliminary. Depends on: the owner.
- [ ] **Recipe and dashboard mockups** use sample data (marked with `TODO`).
- [ ] **Waitlist in production**: set the `PUBLIC_LEAD_*` and `PUBLIC_TURNSTILE_*` variables in Vercel Production so the waitlist works (`.env.example`, `src/components/Waitlist.astro`). Depends on: the owner.
- [ ] **Update `README.md` and `CLAUDE.md` to the new waitlist flow** (the Lúmina OS public leads API with Cloudflare Turnstile, since `25b4489`): both still describe `api/lead.ts` and `public.leads`. Source: status #23.
- [ ] **Rewrite `supabase/leads.sql` with the real `public.leads` schema**: the landing no longer writes there since `25b4489`, but the file is byte-identical in terracore-page, okroot-page and luminaw-page, so update the three copies in the same task. Source: status #19. On 2026-11-08 the migration `wavival_quote_leads` changed the shared table:
  - `leads_product_check` accepts `'terracore'`, `'okroot'`, `'luminaw'` and `'wavival'`.
  - The unique constraint `leads_product_email_key` became the partial unique index `leads_product_email_unique_idx` on `(product, email) where product <> 'wavival'`.
  - New columns: `services`, `country`, `geo_country`, `budget_range`, `currency`, `how_found`, `preferred_channel`, `timeline`, `status` (default `'new'`), `contacted_at`, `notes`; new indexes `leads_product_created_at_idx` and `leads_product_status_idx`.
  - RLS stays enabled with no policies, and the grants to `anon` and `authenticated` stay revoked.

## Engineering standards adoption (audit 2026-12-07)

Read-only audit against engineering-standards v1.14.1, taken on 2026-12-08 (UTC) and rechecked on 2026-12-09 against `dev`. Each item is a gap to close, normally through issue #135 `Adopt engineering-standards`. Branch protection details could not be read and are not listed.

### Repo settings and metadata

- [ ] **License detection**: `null` (no `LICENSE` file).
- [ ] **Stale ruleset**: `17954419` "Branch" (active, `include: []`) targets nothing. Remove it.
- [ ] **Leftover branch**: `docs/recopy-git-flow-v0-19-4`.

### 1. Agent and git flow text

- [ ] **`AGENTS.md` template sections**: 19 lines, only "agent standard" and "This repository"; Commands, Architecture map, Testing, Constraints and Related repositories are missing (the commands live in `CLAUDE.md`).
- [ ] **`CLAUDE.md` imports `@AGENTS.md`**: it imports only `@.agents/agent-standard.md` (line 7) and `@.claude/shared-git-flow.md` (line 213).
- [ ] **`CLAUDE.md` minimal**: 256 lines (Commands, Architecture, Styling, UI copy, Deploy, Database...).
- [ ] **No em-dash and English docs**: 120 em-dashes in 31 tracked files (`CLAUDE.md` 21); `README.md` is in Spanish.

### 2. Enforcement layers

- [ ] **Layer 1**: `package.json` without `@lumina-w/dev-standards`.
- [ ] **Layer 3 on `dev`**: at the audit, `analyze / analyze` was not required, although `codeql.yml` runs on `pull_request`.

### 3. Path standard

- [ ] **Lint rule for relative imports**: no ESLint config (`lint` is `astro check`), no `no-restricted-imports`.

### 4. Pull request flow into `dev`

- [ ] **`validate-pr-base` types**: no `auto_merge_enabled`.
- [ ] **Product CI**: local `ci.yml` job `Typecheck & build` (`pnpm install` on the host) instead of `shared-ci-astro.yml`.
- [x] **Weekly Node audit**: `security-node.yml` audits the pnpm workspace on PRs, pushes and every Monday.
- [ ] **Claude Code Review**: fails on promotion PR #145 and on `chore/adopt-engineering-standards`.
- [ ] **Promotion PR #145 also failed CI**: its checks show failed `audit / npm-audit`, `ci / gate`, `gitleaks` and `Typecheck & build` runs next to later passing ones (23 CI runs cancelled since 2026-12-06).

### 5. Promotion and release

- [ ] **Promotion merges**: run `47946000939` failed on `review / Claude Code Review`; PR #145 is blocked.
- [ ] **Release flow**: no `release.yml`, no tags.
- [ ] **`CHANGELOG.md`**: missing.
- [ ] **`stg`/`main` workflows**: `stg` pins `@v0.26.0`, `main` pins `agents@v4`.

### 6. Delivery

- [ ] **Vercel prebuilt deploy from the `build` stage**: deployed by the Vercel Git integration, with no Dockerfile and no `vercel deploy --prebuilt` (container standard rule 7).

### 7. Container dependencies

- [ ] **pnpm only**: `package-lock.json` and `npm ci`; no `packageManager`.
- [ ] **Dockerfile with four stages, `.dockerignore`, devcontainer**: none exist.
- [ ] **`.nvmrc`**: none; Node `22` in `ci.yml`, `engines` `>=22`.

### 8. AI agents

- [ ] **Adoption issue**: #135 has 7 sections pending.

### 10. Environment

- [ ] **`.env.example` documented**: docs_check reports 4 undocumented `PUBLIC_*` keys.

### Documentation standard

- [ ] **README title, description and sections**: it must open with `# OKroot Landing Page` and the description, plus badges, Environments, Documentation, Contributing, Security and License.
- [ ] **`SECURITY.md`, `LICENSE`, `CHANGELOG.md`**: all missing.
- [ ] **Tables of contents**: missing in `README.md`, `CLAUDE.md`, `AGENTS.md`, `.claude/CHECKPOINT.md`.
- [ ] **docs-check caller**: none.

### Security testing

- [ ] **Weekly Node audit**: no schedule.
- [ ] **DAST**: baseline after deploy and weekly; no caller.

### Design system

- [ ] **UI from the product library**: 20 local `.astro` components in `src/components/` and its own CSS in `src/index.css`; no `@lumina-w/*-ui`. Blocked on `@lumina-w/okroot-ui`.
