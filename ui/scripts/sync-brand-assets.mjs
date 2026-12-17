// The brand files live in src/assets/brands/okroot. Apps serve some of them from fixed public
// URLs (favicons, PWA manifest icons, Apple touch icon), so they keep byte-identical copies.
// `node scripts/sync-brand-assets.mjs` refreshes the copies; `--check` fails when one drifted.
import { copyFileSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const packageRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const workspaceRoot = resolve(packageRoot, "..");
const brandDir = resolve(packageRoot, "src/assets/brands/okroot");

export const brandCopies = {
  "favicon.ico": ["web/public/favicon.ico", "page/public/favicon.ico", "docs/public/favicon.ico"],
  "favicon-32.png": [
    "web/public/favicon-32.png",
    "page/public/favicon-32.png",
    "docs/public/favicon-32.png",
  ],
  "apple-touch-icon.png": ["web/public/images/logo.png", "page/public/apple-touch-icon.png"],
  "icon-192.png": ["web/public/images/logo-192.png"],
  "icon-512.png": ["web/public/images/logo-512.png", "page/public/okroot-logo.png"],
  "icon-maskable-512.png": ["web/public/images/logo-maskable-512.png"],
  "logo.webp": ["page/public/okroot-logo.webp"],
};

export function driftedCopies() {
  const drifted = [];
  for (const [file, copies] of Object.entries(brandCopies)) {
    const source = readFileSync(resolve(brandDir, file));
    for (const copy of copies) {
      let target;
      try {
        target = readFileSync(resolve(workspaceRoot, copy));
      } catch {
        drifted.push(copy);
        continue;
      }
      if (!source.equals(target)) drifted.push(copy);
    }
  }
  return drifted;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (process.argv.includes("--check")) {
    const drifted = driftedCopies();
    if (drifted.length > 0) {
      console.error(`Brand copies differ from ui/src/assets/brands/okroot: ${drifted.join(", ")}`);
      console.error("Run: pnpm --filter @okroot/ui run brand:sync");
      process.exit(1);
    }
  } else {
    for (const [file, copies] of Object.entries(brandCopies)) {
      for (const copy of copies) copyFileSync(resolve(brandDir, file), resolve(workspaceRoot, copy));
    }
  }
}
