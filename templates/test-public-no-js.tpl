// Created by create-claude-app for decision pe.rendering=ssr. See DECISIONS.md.
// Loads every public route with JavaScript disabled and expects real content in <main>.
// Needs a running server: skipped unless E2E=1 (start `npm run dev`, then `E2E=1 npx playwright test`).
import { existsSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "@playwright/test";

test.skip(!process.env.E2E, "set E2E=1 with a running dev server");
test.use({ javaScriptEnabled: false });

// "/" plus every page.tsx below app/(public), with route groups and dynamic segments dropped.
function publicRoutes(): string[] {
  const root = join(process.cwd(), "app/(public)");
  const routes = new Set<string>(["/"]);
  const walk = (dir: string, segments: string[]) => {
    if (!existsSync(dir)) return;
    for (const entry of readdirSync(dir)) {
      const full = join(dir, entry);
      if (statSync(full).isDirectory()) {
        if (entry.startsWith("[")) continue; // dynamic routes need data; test them per entity
        walk(full, entry.startsWith("(") ? segments : [...segments, entry]);
      } else if (entry === "page.tsx") {
        routes.add("/" + segments.join("/"));
      }
    }
  };
  walk(root, []);
  return [...routes];
}

for (const route of publicRoutes()) {
  test(`${route} renders content without JavaScript`, async ({ page }) => {
    const response = await page.goto(route);
    expect(response?.ok(), `${route} responded ${response?.status()}`).toBe(true);
    const text = (await page.locator("main").first().innerText()).trim();
    expect(text.length, `${route} has an empty <main>`).toBeGreaterThan(0);
  });
}
