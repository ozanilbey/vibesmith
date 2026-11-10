// Created by create-claude-app for decision do.testing=unit-e2e. See DECISIONS.md.
// The home page renders a <main> landmark. Needs a running app, so it skips unless E2E=1 is set;
// then playwright.config.ts starts the dev server. `check:e2e` passes on a fresh scaffold and
// runs for real once CI sets E2E.
import { expect, test } from "@playwright/test";

test.skip(!process.env.E2E, "Set E2E=1 to run browser tests against a running app.");

test("home page renders its main landmark", async ({ page }) => {
  const response = await page.goto("/");
  expect(response?.ok()).toBe(true);
  await expect(page.getByRole("main")).toBeVisible();
});
