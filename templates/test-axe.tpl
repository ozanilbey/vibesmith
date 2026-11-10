// Created by create-claude-app for decision ds.accessibility=aa. See DECISIONS.md.
// Runs axe-core (WCAG 2.x A and AA) against public pages. Needs a running server, so it skips
// unless E2E=1; check:a11y therefore passes on a fresh scaffold and becomes real with
// `npm run dev` and `E2E=1 npx playwright test tests/a11y`. Add every public route to PAGES.
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const PAGES = ["/"];

test.skip(!process.env.E2E, "set E2E=1 with a running dev server");

for (const path of PAGES) {
  test(`${path} has no WCAG A/AA violations`, async ({ page }) => {
    await page.goto(path);
    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    const summary = results.violations.map((v) => `${v.id}: ${v.help} (${v.nodes.length} nodes)`);
    expect(summary, summary.join("\n")).toEqual([]);
  });
}
