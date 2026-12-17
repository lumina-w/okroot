import type { BrandFile } from "#ui/brands";

/** What each semantic color role is for. Storybook prints it next to the swatch. */
export const colorUsage: Record<string, string> = {
  "bg-canvas": "Page background behind every screen (Tailwind `bg-canvas`).",
  "bg-surface": "Cards, sheets, inputs and any raised panel (`bg-surface`).",
  "bg-subtle": "Quiet fills inside a surface: chips, empty rows, secondary panels (`bg-subtle`).",
  "bg-inverse": "Black fill reserved for Sign in with Apple, as Apple's guidelines require (`bg-inverse`).",
  "text-primary": "Default text and headings (`text-fg`).",
  "text-soft": "Body copy that sits next to a heading and should read slightly lighter (`text-fg-soft`).",
  "text-muted": "Secondary text: hints, metadata, helper copy (`text-fg-muted`).",
  "text-subtle": "Tertiary text: timestamps, placeholders, taglines (`text-fg-subtle`).",
  "text-inverse": "Text on dark or violet banners where pure white is too harsh (`text-fg-inverse`).",
  "text-on-action": "Text and icons on the action color and on dark fills (`text-on-action`).",
  "text-on-accent": "Text and borders on the deep violet accent (`text-on-accent`).",
  "border-default": "Hairlines between and around surfaces (`border-border`).",
  "border-strong": "Borders of controls that must stay visible: unchecked boxes, outlined buttons (`border-border-strong`).",
  "border-accent": "Border of a highlighted or selected surface (`border-border-accent`).",
  "action-primary": "Primary buttons, links, active navigation and the scrollbar thumb (`bg-action`, `text-action`).",
  "action-primary-hover": "Hover and pressed state of the action color (`bg-action-hover`).",
  accent: "Deep brand violet: data figures, gradients' end stop, emphasis text (`text-accent`).",
  "accent-emphasis": "Strong violet between action and accent, for selected states (`bg-accent-emphasis`).",
  "accent-subtle": "Lightest violet tint: selected rows, icon chips, Pro highlights (`bg-accent-subtle`).",
  "accent-muted": "Light violet tint: skeletons, progress tracks, the canvas glow (`bg-accent-muted`).",
  "focus-ring": "Keyboard focus ring on every interactive element (`ring-focus`).",
  "status-success": "Safe verdict and positive status text and icons (`text-success`).",
  "status-success-subtle": "Background of a safe verdict or success message (`bg-success-subtle`).",
  "status-warning": "Caution verdict and warning text and icons (`text-warning`).",
  "status-warning-fill": "Caution fills that carry no text: bars, dots, meters (`bg-warning-fill`).",
  "status-warning-subtle": "Background of a caution verdict or warning message (`bg-warning-subtle`).",
  "status-danger": "Unsafe verdict, errors and destructive actions (`text-danger`).",
  "status-danger-subtle": "Background of an unsafe verdict or error message (`bg-danger-subtle`).",
};

/** What each text style is for. */
export const fontUsage: Record<string, string> = {
  "display-xl": "The scanner verdict word, one per screen (`text-display-xl`).",
  "display-lg": "Title of the sign-in and sign-up screens (`text-display-lg`).",
  "display-md": "Screen title (`text-display-md`).",
  "display-sm": "Title of a detail screen: recipe, scan, food (`text-display-sm`).",
  "heading-lg": "Section heading inside a screen (`text-heading-lg`).",
  "heading-md": "Card title (`text-heading-md`).",
  "heading-sm": "Small heading: list group, sheet title (`text-heading-sm`).",
  "body-lg": "Lead paragraph and primary button labels (`text-body-lg`).",
  "body-md": "Default body copy (`text-body-md`).",
  "body-sm": "Dense body copy and secondary descriptions (`text-body-sm`).",
  "label-md": "Form labels, chips and secondary buttons (`text-label-md`).",
  "label-sm": "Bottom navigation labels and tiny captions (`text-label-sm`).",
  caption: "Helper text under fields and figures (`text-caption`).",
  eyebrow: "Uppercase kicker above a title (`text-eyebrow`, or `.okroot-text--eyebrow`).",
};

/** Where each brand file is used. */
export const brandFileUsage: Record<BrandFile, string> = {
  "logo.webp": "The OKroot mark in pages and docs (512 px, transparent).",
  "favicon.ico": "Browser tab icon (16, 32 and 48 px).",
  "favicon-32.png": "PNG favicon declared as 32 px, drawn at 64 px for dense screens.",
  "apple-touch-icon.png": "Home screen icon on iOS (180 px, opaque).",
  "icon-192.png": "PWA manifest icon, 192 px.",
  "icon-512.png": "PWA manifest icon and splash, 512 px.",
  "icon-maskable-512.png": "PWA maskable icon with the safe-zone padding Android crops to.",
};
