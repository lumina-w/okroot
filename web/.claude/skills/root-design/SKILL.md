---
name: root-design
description: OBSOLETE (Root v1.0). The current design system is docs/DESIGN-SYSTEM.md (OKroot v2.0). Historical reference only. Original description: Use this skill to generate well-branded interfaces and assets for Root — a PWA for personalized nutrition for people with celiac disease, diabetes, and lactose intolerance in LATAM. Contains essential design guidelines, colors, type, fonts, assets, and UI kit components for designing screens, mocks, marketing pages, or production interfaces in the Root brand.
user-invocable: false
---

# Root — design skill

> **OBSOLETE.** This skill documents the Root v1.0 design system (`#7B4FD8`, rioplatense voice). The official system is now **OKroot v2.0**: read [`docs/DESIGN-SYSTEM.md`](../../../docs/DESIGN-SYSTEM.md) and use the tokens in `src/styles/globals.css`. Do not use `#7B4FD8` or the `vos` voice.

Root is a PWA, mobile-first, Spanish-language (rioplatense, `vos` form) nutrition app. The aesthetic is **premium · light mode · cálido-editorial** — cream does the warmth, deep violet anchors the seriousness, mid-violet is the only vivid accent.

**Tagline:** *Comé limpio. Vivé libre.*

## How to use this skill

1. **Read `README.md`** in this folder first — it has the full content + visual foundations, iconography rules, and a manifest of every other file.
2. **Read `colors_and_type.css`** for the complete token set (CSS vars + semantic classes). Import it or copy values directly.
3. **Browse `preview/`** for specimen cards of each design element (type, color, spacing, components).
4. **Browse `ui_kits/root-pwa/`** for the high-fidelity React recreation of the actual app — copy components from there rather than reinventing.

## When generating new artifacts

- If creating **visual artifacts** (slides, mocks, throwaway prototypes, marketing one-pagers): copy assets out and create static HTML files. Reference `colors_and_type.css` for tokens. Pull JSX components from `ui_kits/root-pwa/` when you need real components.
- If working on **production code**: copy the tokens into your project's CSS, use the JSX components as a visual reference, but write your own implementations against your real backend/state. The kit's components are deliberately cosmetic — they're not production-ready (no a11y polish, no form validation, no error states).

## Defaults to never violate

- Cream `#FAF8F4` is the only base background — never white, never gray.
- Deep `#2A1650` is the primary button color, **not** Violet. Violet is for secondary actions and accents.
- One vivid color active per section — Violet **or** Honey, never both.
- Bricolage Grotesque only for display ≥14px. Plus Jakarta Sans for everything else.
- No gradients. No glassmorphism. No backdrop-blur. No drop shadows except the two named ones (`shadow-elev`, `shadow-hi`).
- Lucide icons, stroke-width **1.8**, never fill.
- Spanish copy in `vos` form (`podés`, `comé`, `querés`) — never `tú` form.
- Emoji only for meal accordion (☀️🌤️🌙🍎). Never elsewhere.

## If the user invokes this skill with no other guidance

Ask what they want to build or design. Useful questions:

- Is this a **new screen** in Root, a **marketing asset** (slide / landing / one-pager), or a **production component**?
- What's the **surface** — mobile PWA (max 448px), desktop landing, or print?
- What's the **goal copy** — and is it for the existing user (already onboarded) or a new visitor?
- Any **constraint** to honor (must use existing tokens, must look like a specific screen, etc.)?

Then act as an expert designer who outputs HTML artifacts _or_ production code depending on the need, using everything in this folder as the source of truth.
