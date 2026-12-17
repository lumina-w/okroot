# Root — Design System

> **Comé limpio. Vivé libre.**

Root is a PWA for personalized nutrition for people with celiac disease, diabetes, and lactose intolerance in LATAM. It is **not** a medical app — it's a tool for food autonomy. The voice is that of a close friend who happens to know nutrition: warm, direct, never condescending.

This design system is the visual + content language for Root. Cream does the warmth, deep violet anchors the seriousness, mid-violet is the only vivid accent.

---

## Sources

This system was built from:

- **`uploads/root-design-brief-claude-design.md`** — full Root v1.0 brief (May 2026, Lúmina W / wavival). The single source of truth for tokens, scales, components and screens.
- **GitHub: `wavival/root-front`** — referenced in the brief but **not accessible** from this environment. The brief was complete enough to build the system without it; if/when the front-end repo is available, components here should be cross-checked against real code.

If you have access to either resource, please re-attach so this system can be reconciled with the source product.

---

## Index

Top-level files:

| Path | Purpose |
|---|---|
| `README.md` | This document — context, content + visual foundations, iconography, manifest |
| `SKILL.md` | Agent-skill front-matter — drop this whole folder into `.claude/skills/root-design/` for Claude Code |
| `colors_and_type.css` | All design tokens — CSS variables for color, type, spacing, radius, shadow + semantic classes |
| `preview/` | 19 specimen cards for the Design System tab (type · colors · spacing · components · brand) |
| `ui_kits/root-pwa/` | High-fidelity interactive React recreation of the Root PWA |
| `uploads/` | Original brief — `root-design-brief-claude-design.md` |

UI kits:

- **`ui_kits/root-pwa/`** — the only product surface. Root is a single PWA.
  - `index.html` — boots the click-through inside an iOS device frame
  - `README.md` — flow notes + file-by-file map + what's faithful vs shortcut
  - Component primitives in `components.jsx` (Button, Input, Pill, Card, Header, BottomNav, Spinner, Mark, Progress)
  - Screens split across `screens-auth.jsx` (Login / Register / Onboarding) and `screens-main.jsx` (Scanner / Diario / Recetas)
  - All Lucide icons inlined in `icons.jsx`
  - `app.jsx` is the route + state machine

There is **no `slides/`** in this system — the brief didn't ship a deck template. If you need one, ask and we'll add it using the visual foundations.

---

## Product context

- **What:** PWA, mobile-first, light-mode only.
- **Who:** Spanish-speaking LATAM users with celiac disease, type 1 or 2 diabetes, and/or lactose intolerance — primarily women in their 20s–40s managing daily eating.
- **Core jobs:** (1) scan a product label and get a verdict ("can I eat this?"), (2) log meals + macros, (3) browse safe recipes filtered by their conditions.
- **Why it exists:** existing apps are either generic fitness trackers (Fittia, MyFitnessPal) that ignore intolerances, or medical apps that feel like compliance. Root sits between them — a smart, warm assistant.

---

## Content fundamentals

Voice = a knowledgeable friend in Buenos Aires. Use **rioplatense Spanish** ("vos" / "podés" / "querés" / "comé"), never neutral "tú / puedes".

### Tone

- **Warm but direct.** Never apologetic, never preachy. "Comé limpio. Vivé libre." is the model — six syllables, two imperatives, zero hedging.
- **No condescension.** Users know their condition better than the app. Avoid "no te preocupes", "tranqui", excessive reassurance.
- **No medical authority.** Root analyzes, suggests, flags — it never diagnoses or prescribes. "Tener cuidado" not "no consumir bajo supervisión médica".
- **Action over explanation.** Verbs first. "Escaneá ahora", "Agregar alimento", "Crear cuenta gratis".

### Casing

- **Sentence case** for buttons, titles, and labels (`Crear cuenta`, not `Crear Cuenta`).
- **UPPERCASE + tracking-widest** only for `micro` labels (tags, form field labels, header eyebrow text).
- Product name `Root` is always capitalized. Tagline `Comé limpio. Vivé libre.` is italicized in display contexts.

### Person

- Second person `vos`, never first-person plural ("nosotros te ayudamos"). The app talks **to** the user, not about itself.
- Verdict copy is direct to the user: `Podés comerlo`, `Tener cuidado`, `No recomendado` — not `Este producto es apto`.

### Specific patterns

- **Verdict labels:** `✓ Podés comerlo` · `⚠ Tener cuidado` · `✕ No recomendado`.
- **Empty states:** invite action, never explain absence. `Todavía no escaneaste nada hoy → Escanear ahora →`.
- **Errors:** what happened + what to do, one short sentence each. `Email o contraseña incorrectos. Probá de nuevo.`
- **Microcopy on flow screens:** sells the next step honestly. Register subtitle: `Gratis. Sin tarjeta. Sin excusas.`

### Emoji & symbols

- **Emoji are reserved for the meal acordeón in Diario only:** ☀️ Desayuno · 🌤️ Almuerzo · 🌙 Cena · 🍎 Snack. No emoji elsewhere — not in buttons, headers, marketing.
- **Unicode checkmarks** for verdict labels: `✓ ⚠ ✕`. These are intentional — they read as semantic, not decorative.
- No "🎉", "💪", "✨", "🥗" or any food/celebration emoji anywhere.

### Numbers & units

- Macros: `28 g` (space between number and unit). Calories: `420 kcal`. Always lowercase units.
- Macro numbers are typeset in Bricolage Grotesque 600 — the only place display type is used at body sizes.
- Decimals use comma in Spanish copy (`1,5 g`), but the JS layer can render `.` if the build pipeline doesn't localize.

### Sample copy library

| Surface | Copy |
|---|---|
| Onboarding step 1 | `¿Qué condiciones manejás?` · `Marcá todas las que apliquen.` |
| Onboarding step 2 | `¿Cuál es tu objetivo?` · `Esto ajusta tus macros diarios.` |
| Onboarding step 3 | `Contanos sobre vos` · `Para calcular tu TDEE.` |
| Scanner idle | `Fotografiar etiqueta` · `o tocá para elegir una foto` |
| Scanner loading | `Analizando con IA…` · `Revisando ingredientes para tu perfil` |
| Verdict OK | `Podés comerlo` |
| Verdict caution | `Tener cuidado` |
| Verdict no | `No recomendado` |
| Recipes filter count | `48 recetas · todas sin TACC y sin lactosa` |
| Empty diario | `Todavía no registraste comidas hoy` · `Empezá por el desayuno →` |
| Auth footer | *Comé limpio. Vivé libre.* (italic, Bricolage, Muted/70) |

---

## Visual foundations

### Color

- **Cream `#FAF8F4` is the only base.** Every screen sits on cream — never white, never gray.
- **Deep `#2A1650` is the only dark surface.** Used for headers on main screens (Scanner, Diario, Recetas) and primary buttons. Never as text on light surfaces — text is `#1A1228` (Text).
- **Violet `#7B4FD8` is the only vivid accent.** CTAs secondary, links, focus rings, active tab in BottomNav, selected onboarding cards, progress bar fill.
- **Honey `#B8863A` is the caution accent.** Never appears in the same section as Violet — they alternate by state.
- Card surfaces are **always pure `#FFFFFF`**, never cream or lavender.
- Lavender / Stone / Mist are interchangeable soft surfaces — pick one per context, do not mix all three.

See `colors_and_type.css` for the complete token set.

### Type

- **Bricolage Grotesque** for all display (≥14px). Organic humanist sans, leaves a little personality. Always 500–700.
- **Plus Jakarta Sans** for everything else — body, UI, labels, captions. Always 400–600.
- **Bricolage never appears below 14px.** Plus Jakarta never appears in titles.
- Macro numbers (`28 g`, `420 kcal`) are the one exception — Bricolage 600 at 18–24px even in dense card layouts.
- Form labels are UPPERCASE Plus Jakarta 11px 500, tracking-wider, Muted color.
- Max line length in body copy: **65 characters** (mobile legibility).

### Spacing

Strict 4px scale. Most-used values: `6 / 8 / 12 / 16 / 20 / 24 / 32`. Screen-level rules:

- **Max content width: 448px** (`max-w-md`), centered on larger viewports.
- **Side padding: 24px** (`px-6`) on every screen.
- **Top safe area: 56px** minimum.
- **Bottom safe area: 96px** to clear the BottomNav.

### Backgrounds

- **No background images. No textures. No gradients. No glassmorphism.** Cream is the background.
- Headers are flat Deep with cream text. Cards are flat white with a `0.5px` border.
- Soft surfaces (Lavender, Stone, Mist) appear as **single solid fills** behind icon tiles, condition cards, or in recipe card headers — never as full-screen backgrounds.

### Animation

Functional only, never decorative. Hard rules:

- **Nothing exceeds 300ms.**
- Hover/focus transitions: `200ms ease-out`.
- Color changes: `150ms`.
- Chevron rotation in accordion: `200ms ease`.
- Scanner result entry: `fade-in + translateY(8px → 0)` over 300ms ease-out.
- Button press: `transform: scale(0.98)`. Card press: `scale(0.99)`.
- Loaders: a single Violet spinner. The scanner spinner is the only infinite loop in the app.
- `prefers-reduced-motion: reduce` disables all transitions except color.

### States

- **Hover (where it exists):** primary buttons go to Deep at 90% opacity; ghost buttons fill with Lavender/40%; cards lift by 0.5px border darkening only — no shadow change.
- **Press:** scale-down only (0.98 / 0.99). No color flip.
- **Focus:** 2px Violet/30% outer ring + Violet border on inputs. Always visible — Root is a keyboard-friendly PWA.
- **Disabled:** opacity 0.4, no other change. No grayed-out fills.

### Borders & elevation

- **Default border is `0.5px solid #DDD6E8`** — half-pixel, near-imperceptible, but it's the entire elevation system.
- Cards have **no shadow** at rest.
- Elevated surfaces (modals, dropdowns): `0 2px 12px rgba(42,22,80,0.08)`.
- Highlighted (scanner result): `0 4px 20px rgba(42,22,80,0.10)`.
- That's the entire shadow vocabulary — 2 named shadows, both very soft, both tinted Deep.

### Corner radii

- `8px` — small icon backgrounds, condition dots
- `12px` — inputs, buttons, larger tags
- `16px` — cards, panels, upload zones
- `50%` — pills, badges, avatars, status dots

**No `4px` and no `24px+`.** Root has a tight radius vocabulary.

### Cards

- **Always pure white** (`#FFFFFF`), never cream-tinted.
- **0.5px Border**, no shadow.
- **`rounded-2xl` (16px)**, except small tag pills (`rounded-full`).
- Interior padding: **16px** all sides.
- The scanner verdict card is the only card with a **4px state bar** along the top edge — it's the strongest moment in the app.

### Transparency & blur

- **No backdrop blur anywhere.** PWAs on cheap Android phones can't render it cleanly.
- Transparency is used in two specific places: badges on Deep headers (`Violet/20% bg + Cream/80% text`), and Muted/70 for the auth tagline footer. Everything else is solid.

### Imagery

- **Root does not ship illustrations.** The product is essentially photographic — recipe cards use a single food emoji in a tiled box as a placeholder, with real food photography substituted in production.
- If product imagery is added later: **warm, naturally-lit, slightly desaturated**. No flat-lay stock photos with cyan plates. No tropical fruit hero shots. No close-ups of chia seeds on dark concrete.

### Layout invariants

- Mobile-first, **fixed `max-w-md` (448px)** centered in any wider viewport.
- BottomNav is **fixed at the bottom** of authenticated main screens (Scanner / Diario / Recetas). Never on auth, onboarding, or detail screens.
- Header is **scroll-pinned** at the top of main screens. Header height is dynamic (saludo + title + optional avatar row).
- No floating action buttons.
- No drawer / hamburger nav. Three tabs, that's it.

---

## Iconography

- **Library:** [Lucide Icons](https://lucide.dev/) — stroke, no fill.
- **Stroke width: `1.8`** — never the default `2` (too heavy for Root's editorial feel).
- **No icon font is shipped** — Lucide is loaded via `lucide-react` in production or its CDN SVG sprites in prototypes. This system links Lucide from CDN.
- Emoji are **not** used as icons (with the single exception of the meal acordeón in Diario — see Content section).
- Unicode glyphs (`✓ ⚠ ✕ →`) are used as semantic markers in verdicts and CTAs — these are part of the type system, not icons.
- No custom SVG illustrations or hand-drawn assets ship with Root.

### Sizes

| Size | Use |
|---|---|
| 16px | Inline with text, inside inputs |
| 20px | Inside buttons, list rows |
| 22px | BottomNav |
| 24px | Primary actions |

### Colors

- Active / primary: Deep or Violet
- Inactive / secondary: Muted
- On dark surfaces: Cream or Cream/60

### Key icons by surface

| Surface | Icon |
|---|---|
| Scanner tab | `ScanLine` |
| Diario tab | `BookOpen` |
| Recetas tab | `ChefHat` |
| Auth back | `ChevronLeft` |
| Accordion | `ChevronDown` |
| Recipe favorite | `Heart` |
| Diario entry delete | `Trash2` |
| Recipes search | `Search` |
| Onboarding selected | `Check` |

**Substitution note:** The brief specifies Lucide. No icon assets exist in the GitHub repo (it was inaccessible), so this system links Lucide from CDN at runtime — that's the brief-prescribed library, not a substitute.

---

*Root · Design System v1.0 · Lúmina W · wavival · May 2026*
