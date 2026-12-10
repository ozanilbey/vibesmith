// Created by {{generator}} (base scaffold). See DECISIONS.md.
// Next's flat config, plus rules merged from config/eslint-rules.json and every fragment in
// config/eslint/*.mjs (each fragment default-exports a flat-config array). Decisions add rules
// through those two places; this file stays fixed.
import { existsSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const require = createRequire(import.meta.url);
const rules = require("./config/eslint-rules.json");

const fragmentsDir = join(dirname(fileURLToPath(import.meta.url)), "config/eslint");
const fragments = existsSync(fragmentsDir)
  ? readdirSync(fragmentsDir)
      .filter((file) => file.endsWith(".mjs"))
      .sort()
  : [];
const fragmentConfigs = [];
for (const file of fragments) {
  const mod = await import(pathToFileURL(join(fragmentsDir, file)).href);
  fragmentConfigs.push(...mod.default);
}

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  { rules },
  ...fragmentConfigs,
  // Command-line scripts and config files talk through console; the no-console rule targets app code.
  { files: ["scripts/**", "config/**", "*.config.*", ".storybook/**"], rules: { "no-console": "off" } },
  globalIgnores([
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    "node_modules/**",
    ".claude/**",
    ".codex/**",
    ".grok/**",
    ".gemini/**",
    ".muse/**",
    ".agents/**",
    "dist/**",
    "storybook-static/**",
  ]),
]);

export default eslintConfig;
