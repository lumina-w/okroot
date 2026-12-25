# CLAUDE.md: okroot ui/

This is the `ui/` component of the okroot monorepo: the `@okroot/ui` design
system, consumed inside the workspace and never published. The repository-wide
rules (agent standard, git flow, CI and release) are in the root `CLAUDE.md`.

- Scope, exports and commands: `ui/README.md`.
- Tokens: `ui/docs/tokens.md`. Edit `ui/src/tokens/tokens.json`, never the
  generated CSS, then run `pnpm --filter @okroot/ui run tokens:build`.
- Brand files: after changing one, run `pnpm --filter @okroot/ui run brand:sync`
  so the copies in the apps stay identical.
- Components that depend on routing, app state or domain types stay in
  `web/src/shared/ui`.
