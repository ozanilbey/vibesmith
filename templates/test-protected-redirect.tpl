// Created by create-claude-app for decision pe.auth. See DECISIONS.md.
// A signed-out visit to a protected route must redirect to sign-in. Needs a running server, so
// it skips unless E2E=1; check:auth therefore passes on a fresh scaffold and becomes real once
// you run `npm run dev` and `E2E=1 npx playwright test tests/auth`. Update PROTECTED_ROUTE when
// the first protected page exists.
import { expect, test } from "@playwright/test";

const PROTECTED_ROUTE = "/dashboard";
const SIGN_IN = /\/(sign-in|login)/;

test.skip(!process.env.E2E, "set E2E=1 with a running dev server");

test("signed-out visit to a protected route redirects to sign-in", async ({ page }) => {
  await page.context().clearCookies();
  await page.goto(PROTECTED_ROUTE);
  await expect(page).toHaveURL(SIGN_IN);
});
