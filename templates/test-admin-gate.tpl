// Created by create-claude-app for decision ad.admin-ui=builtin. See DECISIONS.md.
// An anonymous visit to /admin must be redirected by the (admin) layout. Needs a running server,
// so it skips unless E2E=1; check:admin therefore passes on a fresh scaffold and becomes real with
// `npm run dev` and `E2E=1 npx playwright test tests/admin`.
import { expect, test } from "@playwright/test";

test.skip(!process.env.E2E, "set E2E=1 with a running dev server");

test("anonymous visit to /admin is redirected away", async ({ page }) => {
  await page.context().clearCookies();
  await page.goto("/admin");
  await expect(page).not.toHaveURL(/\/admin/);
});

test("anonymous visit to /admin/users is redirected away", async ({ page }) => {
  await page.context().clearCookies();
  await page.goto("/admin/users");
  await expect(page).not.toHaveURL(/\/admin/);
});
