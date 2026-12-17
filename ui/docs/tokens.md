# okroot-ui tokens

Source of truth: `ui/src/tokens/tokens.json`. `pnpm --filter @okroot/ui run tokens:build`
regenerates `src/styles/tokens.css` and `src/styles/typography.css`; never edit the generated
files (`ui / verify` fails with `tokens:check` when they drift). What each role is for lives in
`src/tokens/usage.ts`, which Storybook prints under **Foundations**, and a test fails when a
token has no description.

## Contents

<!-- toc -->

- [Naming](#naming)
- [Color roles](#color-roles)
- [Typography](#typography)
- [Shape, depth and motion](#shape-depth-and-motion)
- [Fonts and brand files](#fonts-and-brand-files)
- [Migration from the v2.0 names](#migration-from-the-v20-names)
- [Not covered yet](#not-covered-yet)

<!-- tocstop -->

## Naming

The structure follows `@lumina-w/w-ui`. Every token is a CSS custom property with the
`--okroot-` prefix: `--okroot-<category>-<role>[-<variant>]`. Categories: `palette`,
`color`, `font`, `font-family`, `font-weight`, `radius`, `shadow`, `duration`, `easing`.

- `palette` holds raw primitives named by hue and step (`--okroot-palette-violet-500`).
  Components never read them.
- `color` holds semantic roles, the only colors components use
  (`--okroot-color-action-primary`).
- Typography is composite: `--okroot-font-<style>-{family,weight,size,line-height,letter-spacing,text-transform}`.

`theme.css` maps the roles to short Tailwind names, the same family of names as w-ui, and
switches the Tailwind default palette off (`--color-*: initial`), so a hard-coded hue such
as `bg-red-500` produces no CSS.

## Color roles

| Tailwind | Variable | Value |
| --- | --- | --- |
| `canvas` | `--okroot-color-bg-canvas` | cream-50 `#faf8f5` |
| `surface` | `--okroot-color-bg-surface` | white |
| `subtle` | `--okroot-color-bg-subtle` | cream-100 `#f4f0ea` |
| `inverse` | `--okroot-color-bg-inverse` | black |
| `fg` | `--okroot-color-text-primary` | ink-950 `#141414` |
| `fg-soft` | `--okroot-color-text-soft` | ink-800 `#2a2a2a` |
| `fg-muted` | `--okroot-color-text-muted` | gray-600 `#646464` |
| `fg-subtle` | `--okroot-color-text-subtle` | taupe-600 `#6b665e` |
| `fg-inverse` | `--okroot-color-text-inverse` | gray-50 `#f2f2f2` |
| `on-action` | `--okroot-color-text-on-action` | white |
| `on-accent` | `--okroot-color-text-on-accent` | violet-200 `#e9d4ff` |
| `border` | `--okroot-color-border-default` | sand-200 `#e6e1d8` |
| `border-strong` | `--okroot-color-border-strong` | taupe-400 `#8c8780` |
| `border-accent` | `--okroot-color-border-accent` | violet-300 `#c9b3f2` |
| `action` | `--okroot-color-action-primary` | violet-500 `#9433ea` |
| `action-hover` | `--okroot-color-action-primary-hover` | violet-900 `#581c87` |
| `accent` | `--okroot-color-accent` | violet-900 `#581c87` |
| `accent-emphasis` | `--okroot-color-accent-emphasis` | violet-600 `#7a1fd9` |
| `accent-subtle` | `--okroot-color-accent-subtle` | violet-50 `#f3edff` |
| `accent-muted` | `--okroot-color-accent-muted` | violet-100 `#ece1ff` |
| `focus` | `--okroot-color-focus-ring` | violet-500 `#9433ea` |
| `success`, `success-subtle` | `--okroot-color-status-success[-subtle]` | green-700, green-50 |
| `warning`, `warning-fill`, `warning-subtle` | `--okroot-color-status-warning[-fill,-subtle]` | amber-700, amber-500, amber-50 |
| `danger`, `danger-subtle` | `--okroot-color-status-danger[-subtle]` | red-700, red-50 |

## Typography

Families: `font-display` (Bricolage Grotesque) and `font-body` (Plus Jakarta Sans).
Each style has a Tailwind size utility (`text-<style>`: size, line height, letter spacing)
and a full class for plain HTML (`.okroot-text--<style>`: family, weight, transform too).

| Style | Size / line height / tracking | Use |
| --- | --- | --- |
| `display-xl` | 64 / 0.85 / -0.06em | Scanner verdict |
| `display-lg` | 42 / 1 / -0.045em | Sign-in and sign-up title |
| `display-md` | 40 / 1 / -0.045em | Screen title |
| `display-sm` | 36 / 1.02 / -0.04em | Detail screen title |
| `heading-lg` | 22 / inherit / -0.03em | Section heading |
| `heading-md` | 18 / inherit / -0.02em | Card title |
| `heading-sm` | 16 / 1.15 | Small heading |
| `body-lg` | 16 / 1.55 | Lead copy, primary button label |
| `body-md` | 15 / 1.55 | Body copy |
| `body-sm` | 14 / 1.5 | Dense copy |
| `label-md` | 13 | Form labels, chips |
| `label-sm` | 11 | Bottom navigation labels |
| `caption` | 12 / 1.5 | Helper text |
| `eyebrow` | 12 / 1 / 0.08em, uppercase | Kicker above a title |

## Shape, depth and motion

| Token | Value | Tailwind |
| --- | --- | --- |
| `radius-sm` | 8px | `rounded-sm`, bare `rounded` |
| `radius-md` | 12px | `rounded-md` |
| `radius-lg` | 16px | `rounded-lg` |
| `radius-control` | radius-lg | `rounded-control` (inputs, selects, buttons) |
| `radius-surface` | radius-lg | `rounded-surface` (cards, sheets) |
| `shadow-raised`, `shadow-overlay`, `shadow-action`, `shadow-featured`, `shadow-navigation` | see `tokens.json` | `shadow-<name>` |
| `duration-fast`, `-moderate`, `-sheet`, `-slow` | 200, 300, 320, 600 ms | used by `animate-*` |
| `easing-standard` | `cubic-bezier(0.22, 1, 0.36, 1)` | `ease-standard` |

`prefers-reduced-motion` sets every duration to 0.01ms.

## Fonts and brand files

- `@okroot/ui/fonts.css` declares both variable fonts (`src/assets/fonts/`) with
  metric-matched Arial fallbacks. Import it after `theme.css`.
- `src/assets/brands/okroot/` holds the logo, favicons, Apple touch icon and PWA icons
  (`brandFiles` in `src/brands.ts`), exported as `@okroot/ui/brands/okroot/<file>`.
- Apps that need those files at fixed public URLs keep copies: `brand:sync` refreshes them
  from the library and `brand:check` (also a Vitest test) fails when one drifted.

## Migration from the v2.0 names

| Before | Now |
| --- | --- |
| `primary`, `primary-hover`; `ring-primary` | `action`, `action-hover`; `ring-focus` |
| `violet-deep`, `violet-soft`, `violet-mist`, `violet-on`, `violet-line` | `accent-emphasis`, `accent-subtle`, `accent-muted`, `on-accent`, `border-accent` |
| `cream`, `cream-deep`, `cream-warm` | `canvas`, `subtle`, `subtle` |
| `bg-white`; `text-white` | `bg-surface`; `text-on-action` |
| `ink`, `ink-2`, `muted`, `faint`; `text-[#f2f2f2]` | `fg`, `fg-soft`, `fg-muted`, `fg-subtle`; `fg-inverse` |
| `line`, `line-strong` | `border`, `border-strong` |
| `ok`, `caution`, `caution-bar`, `no` (+ `-bg`) | `success`, `warning`, `warning-fill`, `danger` (+ `-subtle`) |
| `text-verdict`, `-title-auth`, `-title`, `-title-detail` | `text-display-xl`, `-lg`, `-md`, `-sm` |
| `text-section`, `-card`, `-display-sm` | `text-heading-lg`, `-md`, `-sm` |
| `text-body`, `-label`, `-nav`, `-micro` | `text-body-md`, `-label-md`, `-label-sm`, `-eyebrow` |
| `font-sans` | `font-body` |
| `rounded-check`/`-md`, `-lg`, `-input`/`-select`, `-card`/`-tile`/`-hero` | `rounded-sm`, `-md`, `-control`, `-surface` |
| `shadow-cta`, `-feature`, `-nav`, `-card` | `shadow-action`, `-featured`, `-navigation`, `-raised` |
| `ease-soft` | `ease-standard` |
| `.bg-feature`, `.bg-hero`, `.text-gradient`, `.t-micro` | `.bg-gradient-featured`, `.bg-gradient-canvas`, `.text-gradient-action`, `.okroot-text--eyebrow` |

Two old classes never existed in the theme and rendered nothing: `shadow-card` and
`bg-surface`. They now resolve (`shadow-raised`, white). `cn()` also learned the token
names: before, `tailwind-merge` read `text-body` as a color and dropped it next to
`text-ink`, so buttons, inputs and some copy rendered at the inherited 14px instead of
their declared size.

## Not covered yet

- `page/` still carries its own `@theme` in `page/src/index.css` and does not import the
  library.
- z-index values are still literal (`z-20` to `z-[90]`); there is no z-index scale.
- A few arbitrary values remain in web (`rounded-[10px]`, one shadow).
