# @okroot/ui

The okroot design system: foundation tokens (`src/tokens/tokens.json`, guide in
[`docs/tokens.md`](docs/tokens.md)), the brand files and fonts, the Tailwind v4 theme
(keyframes, base styles and utilities) and the React components (atoms, molecules,
organisms). It lives
in this monorepo, is versioned on its own (`ui-vX.Y.Z` tags, `ui/CHANGELOG.md`)
and is never published to a registry.

## Using it

`web` depends on it as `"@okroot/ui": "workspace:^1.0.0-rc.0"` and builds it
from source; there is no build step here.

```ts
import { Button, Sheet } from "@okroot/ui";
```

```css
@import "tailwindcss";
@import "@okroot/ui/theme.css";
@import "@okroot/ui/fonts.css";
@source "../../../ui/src"; /* allow-parent-path: Tailwind @source only takes a path relative to the importing CSS file */
```

| Export | What it is |
| --- | --- |
| `.` | Components, `cn()`, `brands`, `brandFiles` and the token descriptions |
| `./tokens.css` | The `--okroot-*` custom properties, no Tailwind needed (Astro, emails) |
| `./typography.css` | The `.okroot-text--<style>` classes |
| `./theme.css` | Tailwind v4 mapping; imports `tokens.css` and `typography.css` |
| `./fonts.css`, `./fonts/*` | The self-hosted fonts and their `@font-face` rules |
| `./tokens.json` | The token source |
| `./brands/okroot/*` | Logo, favicons, Apple touch icon, PWA icons |

Components
that depend on routing, app state or domain types stay in `web/src/shared/ui`.

## Commands

Run from the repository root:

| Command | What it does |
| --- | --- |
| `pnpm --filter @okroot/ui run tokens:build` | Regenerates `tokens.css` and `typography.css` from `tokens.json` |
| `pnpm --filter @okroot/ui run tokens:check` | Fails when the generated CSS is out of date |
| `pnpm --filter @okroot/ui run brand:sync` | Copies the brand files to `web/`, `page/` and `docs/` public folders |
| `pnpm --filter @okroot/ui run brand:check` | Fails when one of those copies differs from the library |
| `pnpm --filter @okroot/ui run lint` | ESLint over `src/` |
| `pnpm --filter @okroot/ui run typecheck` | TypeScript, no emit |
| `pnpm --filter @okroot/ui run test` | Vitest (happy-dom) |
| `pnpm dev --filter=@okroot/ui` | Storybook at http://ui.okroot.localhost:6016 |
| `pnpm --filter @okroot/ui run storybook:build` | Static Storybook in `ui/storybook-static/` |
| `pnpm --filter @okroot/ui run test:a11y` | WCAG 2.2 AA audit (Playwright + axe) of every story in the built Storybook; run `storybook:build` first |

Every exported component has a story next to it (`*.stories.tsx`), with the a11y
addon on. A story whose id ends in `--open` opens its sheet, modal or menu in a
`play` function, and the audit then also checks that portal. Storybook loads Tailwind, the theme and the fonts through `src/styles/storybook.css`;
the **Foundations** section shows every color role, text style, radius, shadow and brand file.
