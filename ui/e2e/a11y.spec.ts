import { readFileSync } from "node:fs";
import { join } from "node:path";
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

interface StoryIndex {
  entries: Record<string, { id: string; type: "story" | "docs" }>;
}

// Every story of the built Storybook, so a new component is audited without
// editing this list. ui has one theme (no dark mode), so stories run once.
const index = JSON.parse(
  readFileSync(join(process.cwd(), "storybook-static/index.json"), "utf8"),
) as StoryIndex;
const storyIds = Object.values(index.entries)
  .filter((entry) => entry.type === "story")
  .map((entry) => entry.id);

test.describe("WCAG 2.2 AA", () => {
  for (const storyId of storyIds) {
    test(`${storyId} has no accessibility violations`, async ({ page }) => {
      await page.goto(`/iframe.html?id=${storyId}&viewMode=story`);
      // A story that throws renders Storybook's error screen and an empty
      // root, which axe would pass; fail it instead.
      await page.locator("#storybook-root > *").first().waitFor({ state: "attached" });
      await expect(page.locator("body")).not.toHaveClass(/sb-show-errordisplay/);
      // "Open" stories open a sheet, modal or menu in their play function;
      // those render in a portal outside the story root.
      const portal = storyId.endsWith("--open") ? '[role="dialog"], [role="listbox"]' : null;
      if (portal) await page.locator(portal).first().waitFor({ state: "visible" });
      const builder = new AxeBuilder({ page }).include("#storybook-root");
      if (portal) builder.include(portal);
      const results = await builder
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
        .analyze();
      expect(results.violations).toEqual([]);
    });
  }
});
