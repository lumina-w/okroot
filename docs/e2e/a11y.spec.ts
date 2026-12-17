import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

// Every page the build emits, read from its sitemap so a new guide is audited
// without editing this test.
test("every page meets WCAG 2.2 AA", async ({ page, request }) => {
  const index = await (await request.get("/sitemap-0.xml")).text();
  const paths = [...index.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]).pathname);
  expect(paths.length).toBeGreaterThan(0);
  for (const path of paths) {
    await page.goto(path);
    await expect(page.locator("main h1")).toBeVisible();
    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .analyze();
    expect(results.violations, path).toEqual([]);
  }
});
