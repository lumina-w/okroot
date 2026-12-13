# Roadmap

Pending work on the `docs/` component. Each item says what is missing and who it depends on; a closed item is deleted (its history stays in git and the pull requests).

## Docs site

- [ ] **Publish `docs.okroot.co`**: the site exists in this folder (Astro, `docs / verify` in CI, `docs` releases) but is not deployed; repo-sync lists it as missing in drift issue lumina-w/engineering-standards#58 (`rules/environments.json` docs `prod: null`). Missing: a Vercel project with Root Directory `docs` and Ignored Build Step `npx turbo-ignore`, the project domain and the Cloudflare DNS record. Depends on: the owner.
- [ ] **First guides**: the site has only its home page. Each guide is a page under `src/pages/` built from `@okroot/ui`; content from the owner (which flows to document first).
