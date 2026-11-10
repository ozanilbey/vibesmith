// Created by create-claude-app for decision ds.responsive=mobile-first. See DECISIONS.md.
// A page that only works at desktop width fails here: at 375px wide there must be no horizontal
// scroll. Needs a running server, so it skips unless E2E=1; check:responsive therefore passes on
// a fresh scaffold and becomes real with `npm run dev` and `E2E=1 npx playwright test tests/responsive`.
import { expect, test } from "@playwright/test";

const PAGES = ["/"];
const PHONE = { width: 375, height: 812 };

test.skip(!process.env.E2E, "set E2E=1 with a running dev server");
test.use({ viewport: PHONE });

for (const path of PAGES) {
  test(`${path} has no horizontal scroll at ${PHONE.width}px`, async ({ page }) => {
    await page.goto(path);
    const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(scrollWidth).toBeLessThanOrEqual(PHONE.width);
  });
}
