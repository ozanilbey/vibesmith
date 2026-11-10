// Created by create-claude-app (base scaffold). See DECISIONS.md.
// Unit tests are tests/**/*.test.ts and run in node. Playwright specs (tests/**/*.spec.ts) are
// not run by vitest; they need a browser and a server.
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: { "@": dirname(fileURLToPath(import.meta.url)) },
  },
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
  },
});
