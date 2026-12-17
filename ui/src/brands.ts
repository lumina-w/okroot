/**
 * OKroot brand files. They are served as package subpaths, not bundled into JavaScript:
 * `@okroot/ui/brands/okroot/<file>`. Apps that need fixed public URLs keep synced
 * copies (`scripts/sync-brand-assets.mjs`).
 */
export const brands = ["okroot"] as const;
export type BrandName = (typeof brands)[number];

export const brandFiles = [
  "logo.webp",
  "favicon.ico",
  "favicon-32.png",
  "apple-touch-icon.png",
  "icon-192.png",
  "icon-512.png",
  "icon-maskable-512.png",
] as const;
export type BrandFile = (typeof brandFiles)[number];
