import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { brandFiles } from "#ui/brands";
import { cn } from "#ui/lib/cn";
import tokens from "#ui/tokens/tokens.json";
import { brandFileUsage, colorUsage, fontUsage } from "#ui/tokens/usage";

const styles = resolve(process.cwd(), "src/styles");
const theme = readFileSync(resolve(styles, "theme.css"), "utf8");
const tokensCss = readFileSync(resolve(styles, "tokens.css"), "utf8");

describe("tokens", () => {
  it("documents every color role, text style and brand file", () => {
    expect(Object.keys(colorUsage).sort()).toEqual(Object.keys(tokens.color).sort());
    expect(Object.keys(fontUsage).sort()).toEqual(Object.keys(tokens.font.style).sort());
    expect(Object.keys(brandFileUsage).sort()).toEqual([...brandFiles].sort());
  });

  it("maps every Tailwind theme variable to a generated custom property", () => {
    const used = [...theme.matchAll(/var\((--okroot-[a-z0-9-]+)\)/g)].map((m) => m[1]);
    expect(used.length).toBeGreaterThan(0);
    for (const name of new Set(used)) {
      expect(tokensCss, name).toContain(`${name}:`);
    }
  });

  it("exposes every color role to Tailwind", () => {
    for (const role of Object.keys(tokens.color)) {
      expect(theme, role).toContain(`var(--okroot-color-${role})`);
    }
  });

  it("keeps cn() aware of token sizes, so a size never replaces a color", () => {
    expect(cn("text-fg", "text-body-md")).toBe("text-fg text-body-md");
    expect(cn("text-body-sm", "text-body-md")).toBe("text-body-md");
    expect(cn("rounded-control", "rounded-surface")).toBe("rounded-surface");
    expect(cn("shadow-raised", "shadow-overlay")).toBe("shadow-overlay");
    expect(cn("font-body", "font-display")).toBe("font-display");
  });
});
