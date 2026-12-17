# CLAUDE.md

Guidance for Claude Code (and other AI agents) working in `web/`, the web app
component of the okroot monorepo. The repository-wide rules (agent standard,
git flow, CI and deploy) are in the root `CLAUDE.md`.

The full working guide — architecture, commands, conventions, and hard rules —
lives in [AGENTS.md](./AGENTS.md). Read it first; it is the single source of truth
and applies in full here.

## Quick reminders for Claude

- Run the four gates before claiming done: `pnpm typecheck`, `pnpm lint`,
  `pnpm test`, `pnpm build`. Report failures with output; never weaken a check
  (no `any`, `@ts-ignore`, `eslint-disable`, or skipped tests) to go green.
- Feature-based layout: keep code in the right `features/<f>/` or `shared/`
  folder, and never import one feature from another (see AGENTS.md → Hard rules).
- HTTP uses the `request()` wrapper in `@/shared/api`; there is no axios. Endpoint
  paths live in `@/shared/api/routes.ts`.
- UI copy is Spanish (es-CO); code, comments, and docs are English.
- Design system: `docs/DESIGN-SYSTEM.md` (OKroot v2.0) is the source of truth;
  update it in the same PR as any visual change. The `root-design` skill
  (`.claude/skills/root-design/`) is obsolete (Root v1.0).

## Database

No database in this frontend. The app is a PWA calling the Django API at
`app.okroot.co/api` (see AGENTS.md → Backend) for all persistence.
Offline data lives client-side in a single Dexie (IndexedDB) instance under
`@/shared/db` — there is no server-side migration story for it.

## CI runner: GitHub-hosted `ubuntu-latest`

CI and automation jobs of the app repos (`*-back`, `*-front`) run on GitHub-hosted
`ubuntu-latest` runners. The shared workflows in `lumina-w/engineering-standards` get it through
`runner-label: ubuntu-latest`. Only the `*-docs` and `*-page` repos stay on the org's
ephemeral `[self-hosted, build, lumina-w]` runner, which runs one job at a time for every
repo in the org: an app job there would queue behind them (and deadlock when a job waits
for checks that need the same runner).

## Git

<!-- shared-git-flow:start -->

### Shared git flow

See the root `CLAUDE.md`.

<!-- shared-git-flow:end -->

Never push or merge directly to `dev`, `stg` or `main`: `stg` and `main`
publish immutable GHCR images and can deploy to Hostinger (see AGENTS.md →
Deploy). All changes go through a PR.

### Issue labels

- `dev-ft-ready`: triggers the dev agent (GitHub Actions)
- `testing-qa-ready`: triggers QA E2E (OpenClaw)
- `testing-sec-ready`: triggers security SAST/DAST
- `priority:critical` / `priority:high` / `priority:medium` / `priority:low`
- `feature`, `bug`

## Security

- No secrets belong in this repo. Runtime config is `VITE_*` env vars (see
  `.env.example`): API base URL, Google OAuth client ID, auth storage key name, token refresh buffer,
  build env label — none of them are credentials.
- Auth is JWT with silent refresh (see AGENTS.md → Backend); the token lives
  client-side via the auth store, not in a cookie set by this app.
- The public Nginx proxy in `deploy/` sets CSP headers. The staging and
  production setup, verification, and rollback runbook is
  `deploy/DEPLOYMENT.md`. The VPS pulls immutable GHCR digests and
  never builds this repository.

## Allowed without confirmation

`pnpm dev|build|typecheck|lint|test|format`, read-only git (`status`, `log`,
`diff`, `branch -a`), `gh pr view|checks`.

## Never do

- Push or merge directly to `dev`, `stg` or `main` (`stg` and `main` publish
  images and can deploy to the VPS).
- Commit `.env` or real secrets.
- Weaken a gate to go green: no `any`, `@ts-ignore`, `eslint-disable`, or
  skipped tests (see AGENTS.md → Conventions).
- Import across features directly, or instantiate a second `Dexie()` (see
  AGENTS.md → Hard rules).
- Run destructive git commands (`reset --hard`, `push --force`) without
  explicit confirmation.

## Done criteria

The four gates in AGENTS.md → Commands all pass: `pnpm typecheck`, `pnpm
lint`, `pnpm test`, `pnpm build`.
