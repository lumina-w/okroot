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

- [ ] **Align the scanner macro keys with the API** (`kcal` vs `calories`): the `ScanMacros` field names are assumed; confirm them with the backend serializer. Also in okroot-back. Source: status #1.
- [ ] **Single Pro price across back, app and landing**: currency and an annual plan; today only USD 4.99 monthly through Stripe. Also in okroot-back and okroot-page. Depends on: the owner (decision D2).
- [ ] **Test the native app on a real device and publish it**: camera and gallery in the scanner, Google and Apple sign-in, the Apple authorization code used for revocation, and offline sync inside the WebView.
- [ ] **Native launcher icons and splash screens with the OKroot logo**: Android `res/mipmap-*` (`ic_launcher`, `ic_launcher_round`, `ic_launcher_foreground` and the adaptive icon background), Android `res/drawable*/splash.png` and iOS `Splash.imageset` still carry the Capacitor default. Generate them from the OKroot brand master (`page/design/logo.png`, 1920x1080), so they are not upscaled from a 512 px icon. The PWA icons, favicons and the iOS `AppIcon-512@2x.png` already come from the master.
- [ ] **Tell the user when signing in cancelled a pending account deletion** in the native app (the API returns `account_reactivated`).
- [ ] **Visual review on a real device of the screens with the new bottom nav**; confirm it stays hidden in auth and onboarding. Source: `.claude/CHECKPOINT.md`.
- [ ] **Finish the v2 design migration**: `Terms` and `Privacy` (the legacy `globals.css` aliases are already gone). Source: `docs/DESIGN-SYSTEM.md` section 11.
- [ ] **Update `docs/DESIGN-SYSTEM.md` sections 3 and 4** (aliases and radii) to the state of `globals.css`. Source: `docs/DESIGN-SYSTEM.md` section 12, status #21.
- [ ] **Confirm the `ok` and `caution` colors with the brand**. Source: `docs/DESIGN-SYSTEM.md` section 3. Depends on: the owner.
- [ ] **Wire `ErrorBoundary` to Sentry or an alternative**: observability is console-only (`src/shared/components/ErrorBoundary.tsx` line 24).
- [ ] **End-to-end tests and page render tests**: none end-to-end; most pages lack component-level render tests.
- [ ] **Central product catalog**: read plans, prices, limits and public features at runtime from the central API, without redeploying. Also in okroot-page. Depends on: the contract and the publishing flow, not defined yet.
- [ ] **Activate the deploy**: the `okroot-vps` runner, the `DEPLOY_ENABLED_STG`/`DEPLOY_ENABLED_PROD` variables and the other repository variables, secrets and DNS. Also in okroot-back. Depends on: the owner.

## Engineering standards adoption (audit 2026-12-07)

Read-only audit against engineering-standards v1.14.1, taken on 2026-12-08 (UTC) and rechecked on 2026-12-09 against `dev`. Each item is a gap to close, normally through issue #170 `Adopt engineering-standards`. Branch protection details could not be read and are not listed.

### Repo settings and metadata

- [ ] **License detection**: `other/NOASSERTION`; see the LICENSE item below.
- [ ] **Stale ruleset**: `16610545` "Branch" (`include: []`) targets nothing. Remove it.
- [ ] **Leftover branches**: `chore/align-main-gates`, `docs/recopy-git-flow-v0-19-4`, `fix/bottom-nav-visibility` without an open PR; the adoption branches behind stale PRs #157 and #165.

### 1. Agent and git flow text

- [ ] **`AGENTS.md` template sections**: headings are agent standard, Commands, Architecture (feature-based), Conventions, Native app, Deploy, Backend; Project, Architecture map, Testing, Constraints and Related repositories are missing.
- [ ] **`CLAUDE.md` imports `@AGENTS.md`**: it imports only `@.agents/agent-standard.md` (line 11) and `@.claude/shared-git-flow.md` (line 53).
- [ ] **`CLAUDE.md` minimal**: 101 lines, including Database, CI runner, Security and Done criteria.
- [ ] **No em-dash**: 445 em-dashes in 112 tracked files on `dev` (2026-12-09).

### 2. Enforcement layers

- [ ] **Layer 1**: `package.json` has no `@lumina-w/dev-standards` and no `prepare` script running `setup.sh`.
- [ ] **Layer 3 on `dev`**: at the audit, `audit / pnpm-audit` and `analyze / analyze` were not required, although `security.yml` and `codeql.yml` are on `dev`. Run repo-sync for the repository.

### 3. Path standard

- [ ] **`shared-no-parent-paths.yml` caller**: no `paths.yml` on `dev`; open PR #186 `refactor/adopt-path-standard`.
- [ ] **`no-restricted-imports` for relative imports**: not in `eslint.config.js`; relative imports remain (`src/test/setup.ts`, `src/shared/ui/organisms/DatePickerModal.tsx`, `src/test/mocks/server.ts`).

### 4. Pull request flow into `dev`

- [ ] **`validate-pr-base` types**: no `auto_merge_enabled`.
- [ ] **Product CI**: local `ci.yml` (job `Lint · typecheck · test · build` runs `pnpm install` on the host, plus `Build production image`) instead of `shared-ci-vite-react.yml`.
- [x] **gitleaks on PR and push**: `ci.yml` on PRs, `security.yml` on pushes.
- [ ] **Claude Code Review**: fails on promotion PR #179 (run `47955204231`: "A bot acted on this pull request, but its author does not have write access").

### 5. Promotion and release

- [ ] **Promotion merges**: run `47945988284` failed; PR #179 is blocked; `stg` head from 2026-12-06.
- [ ] **Release flow and `images` job**: no `release.yml`, no tags or releases.
- [ ] **`CHANGELOG.md`**: missing.
- [ ] **`stg`/`main` workflows**: `stg` pins `@v0.26.0`, `main` pins `agents@v4`.

### 6. Delivery

- [ ] **CD image, Trivy and GHCR**: local `cd-production.yml`, not `shared-cd-docker-publish.yml`; Trivy scans `CRITICAL` only (standard: fixable `CRITICAL` and `HIGH`), no `.trivyignore`, no `target: runtime`.
- [ ] **CD health**: the last `main` CD run `47554205780` (2026-12-05) failed in "Build, scan and push image to GHCR"; the last `stg` run `47686460983` passed.
- [ ] **One image for every environment**: `VITE_API_BASE_URL` is baked per environment as a build arg (`https://app.okroot.co/api`, `https://stg.okroot.co/api`); the standard is a relative `/api/v1` and one image.
- [ ] **CD reruns tests on the host**: the `verify` job runs `pnpm install/lint/typecheck/test/build` on the runner.

### 7. Container dependencies

- [ ] **Four stages `deps/dev/build/runtime`**: `Dockerfile` has `build` and `final` only.
- [ ] **Non-root runtime**: no `USER` in `Dockerfile`.
- [ ] **`.dockerignore` excludes `.env*`**: it lists `.env`, `.env.local` and `.env.*.local` only; `.env.production` would enter the context.
- [ ] **`.nvmrc` single source**: `.nvmrc` pins `24`, but Node `24` is still repeated in `ci.yml`, `cd-production.yml` and `Dockerfile` instead of read from it.
- [ ] **CI tests in the `dev` image**: `ci.yml` installs on the host.
- [ ] **Devcontainer**: no `.devcontainer/`.

### 8. AI agents

- [ ] **Adoption issue**: #170 has 7 sections pending; stale agent PRs #157 (open) and #165 (draft).
- [ ] **Old `dev-ft-ready` issues**: #59, #64 and #66 open since 2026-09-30 with `dev-ft-ready` and no PR.

### Documentation standard

- [ ] **README title and description**: it must open with `# OKroot Frontend` and repeat the description.
- [ ] **README sections**: Environments, Documentation and Security are missing; "Deploying to Hostinger" is present.
- [ ] **`SECURITY.md`**: missing.
- [ ] **`LICENSE`**: custom "PROPRIETARY SOFTWARE LICENSE" with an individual, not Lúmina W, as copyright holder.
- [ ] **`CHANGELOG.md`, `docs/architecture.md`**: missing.
- [ ] **Tables of contents**: missing in `README.md`, `CLAUDE.md`, `AGENTS.md`, `docs/DESIGN-SYSTEM.md`, `docs/AUDIT-2026-05-24.md`, `.claude/CHECKPOINT.md`.
- [ ] **Broken link**: `docs/AUDIT-2026-05-24.md` line 10 points to `./AUDIT-2026-05-13.md`, which is not tracked.
- [ ] **docs-check caller**: none.

### Security testing

- [x] **gitleaks on PR and push**: `ci.yml` on PRs, `security.yml` on pushes.
- [ ] **Trivy `CRITICAL` and `HIGH`**: `CRITICAL` only.
- [ ] **DAST**: no caller.

### Design system

- [ ] **UI from the product library**: no `@lumina-w/*-ui` dependency; local components under `src/shared/ui/` and a local `root-design` skill with its own CSS (`.claude/skills/root-design/colors_and_type.css`, `docs/design-system/theme.css`). Blocked on `@lumina-w/okroot-ui`, which does not exist.
