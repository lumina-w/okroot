# Contributing to okroot

## Contents

<!-- toc -->
- [Before you start](#before-you-start)
- [Setup](#setup)
- [Branches and commits](#branches-and-commits)
  - [Branch names](#branch-names)
  - [Commit messages](#commit-messages)
- [Making a change](#making-a-change)
- [Checks a pull request needs](#checks-a-pull-request-needs)
- [Review](#review)
<!-- tocstop -->

## Before you start

Every contributor, person or AI agent, follows the
[agent standard](/.agents/agent-standard.md) and the
[git flow](/.claude/shared-git-flow.md) of this repository. They cover
branches, commits, pull requests, verification and merging; this file only
adds what is specific here.

## Setup

Everything runs in the `dev` stage of the Docker image; nothing is installed
on the host. Copy `.env.example` to `.env.local`, then `make build` and
`make up`. Real Anthropic, Cloudinary and Stripe keys are only needed to call
those services by hand: tests mock them.

## Branches and commits

The values below come from `rules/flow.json` (`branch_naming`) and
`rules/commit-format.env` in `lumina-w/engineering-standards`, which the hooks
and CI enforce. A test there keeps this table identical to them.

### Branch names

Format: `<type>/<short-kebab-case-description>`, or
`<type>/<TICKET-123>-<description>` with a ticket.

| Type | Use it for |
|---|---|
| `feature` | A new capability (`feat` is accepted too) |
| `fix` | A bug fix |
| `chore` | Maintenance with no behaviour change |
| `refactor` | Restructuring code without changing behaviour |
| `docs` | Documentation only |
| `test` | Tests only |
| `security` | A security fix or hardening |

- One task, one branch, one pull request.
- Never a `claude/` prefix or any tool's auto-generated name.
- Exempt: `renovate/*` and `dependabot/*`, opened by bots.

### Commit messages

Format: `<type>(<scope>): <imperative description>`

| Rule | Value |
|---|---|
| Scope | Mandatory, from the list below |
| Header length | 72 characters at most (a trailing ` (#<number>)` does not count) |
| Description | Imperative, lowercase after `: `, no trailing period, no em dash |
| Body | Optional: why the change exists, not what the diff does |
| Breaking change | `!` after the scope and a `BREAKING CHANGE:` footer |

| Type | Use it for |
|---|---|
| `feat` | A new feature |
| `fix` | A bug fix |
| `docs` | Documentation only |
| `style` | Formatting with no logic change |
| `refactor` | Code change that neither fixes nor adds |
| `perf` | A performance improvement |
| `test` | Adding or fixing tests |
| `build` | Build system, packaging or dependency tooling |
| `ci` | CI configuration and workflows |
| `chore` | Maintenance that fits no other type |
| `revert` | Reverting an earlier commit |

| Scope | Area |
|---|---|
| `api` | API endpoints and contracts |
| `ui` | User interface |
| `db` | Database, models and migrations |
| `auth` | Authentication and authorization |
| `ci` | CI pipelines |
| `deploy` | Deployment and infrastructure |
| `docs` | Documentation |
| `config` | Configuration and rules |
| `tests` | Test suites and fixtures |
| `security` | Security controls |
| `deps` | Dependencies |
| `core` | Core domain logic |
| `seo` | Search engine optimization |
| `a11y` | Accessibility |
| `billing` | Billing and payments |
| `release` | Versions and releases |

Examples: `feat(auth): add password reset endpoint`,
`fix(ui): keep the toast above open dialogs`.

The pull request title uses the same format; it becomes the merge commit's
message.

## Making a change

1. Branch from `dev`, named as above.
2. Make the change with its test, and update any doc it makes false.
3. Commit in the format above.
4. Run the checks below, then open the pull request into `dev`.

The exact commands are in [`AGENTS.md`, Commands](/AGENTS.md#commands).

## Checks a pull request needs

| Check | What it verifies |
|---|---|
| `api / lint` | `ruff check .` and `ruff format . --check` in `api/` |
| `api / migrations` | `makemigrations --check --dry-run` finds no missing migration |
| `api / tests` | `python manage.py test apps/` against PostgreSQL 16 |
| `api / production image` | The `runtime` stage of `api/Dockerfile` builds |
| `deploy / scripts` | Syntax of every `deploy/` script and their tests |
| `workspace` | The pnpm lockfile matches, every root script is described, Turborepo resolves every task |
| `gitleaks` | The pull request's commits hold no secret |

The `api` jobs run only when `api/` changed, `deploy / scripts` only when
`deploy/` changed, `workspace` only when the pnpm workspace changed. `gate`, the only required check, needs all of them and
fails when one failed or was cancelled; a skipped job passes.

Security runs outside `ci.yml`, on every pull request, every push to `dev`,
`stg` and `main` and every Monday:

| Workflow | Checks |
|---|---|
| `codeql.yml` | `analyze / analyze` (Python, `api/`) and `analyze-js / analyze` (JavaScript and TypeScript) |
| `security.yml` | `audit / pip-audit` and `audit / bandit` (`api/`); `secrets` runs gitleaks on pushes and the weekly run |
| `security-node.yml` | `audit / pnpm-audit`: high and critical advisories of the pnpm workspace; reports, never blocks |

## Review

Pull requests into `dev` merge automatically once the required checks are
green (`automerge-dev.yml`); the repository has no `.github/CODEOWNERS` yet.
Promotion to `stg` is scheduled and `stg -> main` is merged by the owner.
