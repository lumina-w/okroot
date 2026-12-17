import { readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const packageRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const tokens = JSON.parse(readFileSync(resolve(packageRoot, "src/tokens/tokens.json"), "utf8"));

const PREFIX = "okroot";
const HEADER = "/* Generated from src/tokens/tokens.json by scripts/generate-tokens.mjs. Do not edit by hand. */";

const cssVar = (...parts) => `--${PREFIX}-${parts.join("-")}`;

// "{palette.violet-500}" becomes var(--okroot-palette-violet-500), so every role keeps a
// readable link to its primitive in the generated CSS.
const resolveValue = (value) =>
  String(value).replace(/\{([a-z0-9-]+)\.([a-z0-9-]+)\}/g, (match, group, key) => {
    if (!(group in tokens) || !(key in tokens[group])) {
      throw new Error(`Unknown token reference ${match}`);
    }
    return `var(${cssVar(group, key)})`;
  });

const entries = [];
const add = (name, value) => {
  if (value !== null && value !== undefined) entries.push([name, value]);
};

for (const [key, value] of Object.entries(tokens.palette)) add(cssVar("palette", key), value);
for (const [key, value] of Object.entries(tokens.color)) add(cssVar("color", key), value);
for (const [key, value] of Object.entries(tokens.font.family)) add(cssVar("font-family", key), value);
for (const [key, value] of Object.entries(tokens.font.weight)) add(cssVar("font-weight", key), value);
for (const [key, style] of Object.entries(tokens.font.style)) {
  add(cssVar("font", key, "family"), `var(${cssVar("font-family", style.family)})`);
  add(cssVar("font", key, "weight"), `var(${cssVar("font-weight", style.weight)})`);
  add(cssVar("font", key, "size"), style.size);
  add(cssVar("font", key, "line-height"), style.lineHeight);
  add(cssVar("font", key, "letter-spacing"), style.letterSpacing);
  add(cssVar("font", key, "text-transform"), style.textTransform);
}
for (const group of ["radius", "shadow"]) {
  for (const [key, value] of Object.entries(tokens[group])) add(cssVar(group, key), value);
}
for (const [key, value] of Object.entries(tokens.motion.duration)) add(cssVar("duration", key), value);
for (const [key, value] of Object.entries(tokens.motion.easing)) add(cssVar("easing", key), value);

const tokensCss = [
  HEADER,
  "",
  ":root {",
  ...entries.map(([name, value]) => `  ${name}: ${resolveValue(value)};`),
  "}",
  "",
  "@media (prefers-reduced-motion: reduce) {",
  "  :root {",
  ...Object.keys(tokens.motion.duration).map((key) => `    ${cssVar("duration", key)}: 0.01ms;`),
  "  }",
  "}",
];
writeFileSync(resolve(packageRoot, "src/styles/tokens.css"), `${tokensCss.join("\n")}\n`);

// One class per text style, so components and plain HTML (Astro, Django emails) share the scale.
const typography = [HEADER, "@layer components {"];
for (const [key, style] of Object.entries(tokens.font.style)) {
  const props = [
    ["font-family", "family", "family"],
    ["font-weight", "weight", "weight"],
    ["font-size", "size", "size"],
    ["line-height", "lineHeight", "line-height"],
    ["letter-spacing", "letterSpacing", "letter-spacing"],
    ["text-transform", "textTransform", "text-transform"],
  ].filter(([, field]) => style[field] !== null);
  typography.push(
    `  .okroot-text--${key} {`,
    ...props.map(([prop, , suffix]) => `    ${prop}: var(${cssVar("font", key, suffix)});`),
    "  }",
  );
}
typography.push("}");
writeFileSync(resolve(packageRoot, "src/styles/typography.css"), `${typography.join("\n")}\n`);
