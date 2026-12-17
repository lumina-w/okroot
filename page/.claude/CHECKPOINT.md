# Checkpoint

## Current state

- Static Astro landing for OKRoot on the `dev -> stg -> main` flow; CI calls lumina-w/engineering-standards shared workflows at `v1.11.1` (upgrade PR #134).
- `.agents/agent-standard.md` is the byte-for-byte copy of `docs/agent-standard.md` at `v1.11.1`, recopied by the release upgrade PR; `AGENTS.md` and `CLAUDE.md` now name that version.
- `renovate.json` exists (preset pinned to `v1.11.1` by the upgrade PR); there is no `.github/dependabot.yml`.
- `CONTRIBUTING.md` exists with the "Branches and commits" section from `templates/docs/CONTRIBUTING.md` (issue #135, this change).

## What this change did (issue #135, Adopt engineering-standards)

- v1.4.0, v1.6.0 and v1.9.0 step 3 (recopy `.agents/agent-standard.md`): already done by the release upgrade PR; only the stale `v1.6.0` version note in `AGENTS.md` and `CLAUDE.md` was updated to `v1.11.1`.
- v1.7.0: created `CONTRIBUTING.md` from the template, with the "Branches and commits" section copied unchanged and the repo-specific parts (setup, base branch `dev`, checks, review) filled in. TOC written by hand in the template's format.
- v1.9.0 step 1: already done on `dev` by the upgrade PR (`renovate.json` present, no Dependabot config).
- `npm run lint` and `npm run build` pass.

## Pending

- v1.9.0 step 2: `docs_check.py --enforce` was not run (the agent could not run Python in its sandbox), and the repo has no `shared-docs-check.yml` caller to set `enforce: true` on. Needs: add a `docs` caller workflow, run the check, fix findings. Known gaps from the script's required-files list: `SECURITY.md`, `LICENSE` (owner decides the license), `CHANGELOG.md`; README title must be `# OKroot Landing Page` plus the GitHub description.
- `docs_toc.py --fix` not run on `CONTRIBUTING.md` (same reason); the hand-written TOC follows the template.
- Earlier adoption steps (v1.2.0 docs job, v1.3.0 documentation file set, slimming `CLAUDE.md` to import `@AGENTS.md`) overlap with the item above.
- Once every caller is on 1.0.0+, the owner deletes `PROMOTE_TOKEN`, `BRANCH_PROTECTION_TOKEN` and this repo's `DEV_STANDARDS_DEPLOY_KEY` secret (carried over from #109).
