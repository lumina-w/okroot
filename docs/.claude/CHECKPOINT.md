# Checkpoint: okroot-docs

## Current state

- Public, Markdown-only docs repo for OKroot customers. No public guide yet.
- CI: gitleaks, Docs hygiene (`git diff --check`, workflow YAML parse), gate, commit lint, PR title, PR base. Workflow refs on engineering-standards v1.7.0 (PR #78).
- `CONTRIBUTING.md` exists, with the "Branches and commits" section copied unchanged from the v1.7.0 template.

## This change (issue #79, draft PR #80, branch `docs/adopt-engineering-standards-v1-7-0`)

- Added `CONTRIBUTING.md` from `templates/docs/CONTRIBUTING.md` of engineering-standards v1.7.0. "Branches and commits" is verbatim; the other sections are filled in for this repo. "Setup" and "Review" were left out: nothing repo-specific to say yet.
- Added the `## Contents` table to `AGENTS.md` (two `##` sections), the way `docs_toc.py --fix` would. `.agents/agent-standard.md` is left alone because it is a byte-for-byte copy.

## Pending

- `docs_toc.py --fix` could not be run in the agent sandbox; the tables were written by hand to match its output. Run `docs_toc.py` (check mode) to confirm.
- The repo has no `docs / toc` CI check (`shared-docs-check.yml`) yet; adopting it is a separate task.
- The `dev-agent` label does not exist in this repo, so PR #80 has no label.
- `.claude/shared-git-flow.md` does not exist in this repo, so CONTRIBUTING links only the agent standard.
