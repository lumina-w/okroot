# Root PWA — UI kit

Interactive recreation of the Root PWA based on the v1.0 design brief.

## Run

Open `index.html` in a browser. The app boots into the Login screen inside an iOS device frame.

## Flow

1. **Login** — `ana@hola.ar` / any password (`demo1234` pre-filled). Tap **Ingresar**.
2. Or tap **Crear cuenta gratis** → fill the **Register** form → continue to **Onboarding**.
3. **Onboarding** — 3 steps (conditions / goal / TDEE data). Tap **Empezar a usar Root** to enter the app.
4. **Main app** — three tabs in the BottomNav:
   - **Scanner** — tap the upload zone to trigger an analysis (1.4s spinner, then a verdict card cycles through OK → Caution → No). Tap *Guardar al diario* to push it into the diary and tab back to Scanner.
   - **Diario** — daily macros summary, four meal acordeóns (Desayuno / Almuerzo / Cena / Snack), weekly day strip.
   - **Recetas** — filter chips + searchable list of recipe cards. Tap the heart to favorite/unfavorite.

## Files

| File | Role |
|---|---|
| `index.html` | Host — boots React, mounts `<RootApp/>` inside an iOS frame |
| `ios-frame.jsx` | Starter iOS device frame (status bar, home indicator) |
| `icons.jsx` | All Lucide icons used in the kit (stroke 1.8, no fill) |
| `components.jsx` | Primitives: `RootButton`, `RootInput`, `RootPill`, `RootCard`, `RootHeader`, `RootBottomNav`, `RootSpinner`, `RootMark`, `RootProgress` |
| `screens-auth.jsx` | `ScreenLogin`, `ScreenRegister`, `ScreenOnboarding` |
| `screens-main.jsx` | `ScreenScanner`, `ScreenDiario`, `ScreenRecetas` + `VerdictCard`, `MealAccordion` |
| `app.jsx` | `RootApp` — state machine that routes between login → onboarding → main |

## What's a high-fidelity recreation vs a shortcut

**Faithful to the brief:**

- Color tokens (Deep / Violet / Cream / Lavender / Stone / Honey) used exactly as specified
- Bricolage Grotesque for display, Plus Jakarta Sans for UI
- `0.5px` hairline borders, no shadows on resting cards, 4px state bar on verdict
- Lucide icons at stroke-width 1.8, never fill
- iOS safe-area paddings (56px top, 96px+ bottom for BottomNav)
- All copy in rioplatense Spanish, `vos` form throughout
- Verdict labels with unicode `✓ ⚠ ✕`
- Meal accordion emoji (☀️🌤️🌙🍎) — the only emoji in the app

**Shortcuts (intentional, not production code):**

- Login accepts any input — there's no real auth
- Scanner doesn't open the camera; it simulates a 1.4s analysis and cycles through three sample products
- Diario's "Add" buttons are wired but no add-flow sheet is implemented
- Recipe cards link to a "Ver receta completa" button with no detail screen behind it
- Weekly day strip is static (always Wednesday the 12th)

These are placeholders, not invented designs — the brief did not specify a camera UI, food-search sheet, or recipe-detail screen. Add them when reference exists.
