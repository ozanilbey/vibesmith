// Created by create-claude-app for decision pm.signup (invite or waitlist). See DECISIONS.md.
// Signup without a valid invite token must be refused by the server, not just hidden by the UI.
// Browser tests need a running app and database, so this file skips unless E2E=1 is set; then
// playwright.config.ts starts the dev server. `check:auth` therefore passes on a fresh scaffold
// and runs for real in CI once E2E is set there.
import { expect, test } from "@playwright/test";

test.describe("invite-only signup", () => {
  test.skip(!process.env.E2E, "Set E2E=1 to run browser tests against a running app.");

  test("the signup endpoint refuses a request without an invite token", async ({ request }) => {
    const email = `nobody+${Date.now()}@example.com`;
    const response = await request.post("/api/auth/sign-up/email", {
      data: { email, password: "correct-horse-battery-staple", name: "No Invite" },
    });
    expect(response.status()).toBeGreaterThanOrEqual(400);
    expect(response.status()).toBeLessThan(500);
  });
});
