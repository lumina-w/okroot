# Checkpoint

## Current state
- Branch `docs/adopt-engineering-standards-v1-7-0`, based on `dev` at bf74692 (engineering-standards v1.6.0, #155).
- UI runs on OKroot design system v2.0 (`docs/DESIGN-SYSTEM.md`).
- Four gates green locally: typecheck, lint, test (64 files, 337 tests), build.

## What this change did (issue #159)
- Added `CONTRIBUTING.md`, created from `templates/docs/CONTRIBUTING.md` of
  `lumina-w/engineering-standards` because the repo had none. The "Branches and commits" section is
  copied unchanged; the other sections are filled with this repo's values (base `dev`, the CI check
  names from `ci.yml`, `pr-title.yml`, `validate-pr-base.yml` and the gitleaks job).
- The table of contents was written by hand in the exact `docs_toc.py` format: the agent could not run
  `docs_toc.py --fix` in its sandbox.
- The template's `docs / toc` check row was left out: this repo has no docs TOC workflow.
- Workflow ref upgrade to v1.7.0 is handled separately in PR #158.

## Pending
- Run `python3 docs_toc.py CONTRIBUTING.md` (check mode) to confirm the hand-written TOC.
- If a `docs / toc` check is added to CI later, add it to the table in `CONTRIBUTING.md`.
- Previous pending items (issue #60): visual check of bottom nav on a real device; confirm with product
  that the nav stays hidden on onboarding and auth screens.
- Owner: make sure the `AUTOMERGE_APP_PRIVATE_KEY` secret is available to this repo.
