// Bank script: the shared loader for the scripts and example tools, reading questions/*.yaml raw
// (no schema check; validate.mjs does that) and iterating actions and questions.

// Modules
import { readFileSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import YAML from "yaml";

export const root = join(dirname(fileURLToPath(import.meta.url)), "..");
export const questionsDir = join(root, "questions");

// Words
/** Claude Code's words, as src/adapters/claude-code/index.ts declares them (a test keeps the two equal). */
export const CLAUDE_WORDS = { agent: "Claude Code", generator: "create-claude-app", package: "@vibesmith/claude", rulesFile: "CLAUDE.md", skillsDir: ".claude/skills", settingsFile: ".claude/settings.json", hooksDir: ".claude/hooks" };

/** Every {{placeholder}} the words know, replaced; unknown braces are left alone. */
export function fillWords(text, words = CLAUDE_WORDS) {
  return String(text).replace(/\{\{(\w+)\}\}/g, (m, k) => (k in words ? words[k] : m));
}

// Loading
/** Load every domain file in filename order. base.yaml first by name. */
export function loadBank() {
  const files = readdirSync(questionsDir)
    .filter((f) => f.endsWith(".yaml"))
    .sort((a, b) => (a === "base.yaml" ? -1 : b === "base.yaml" ? 1 : a.localeCompare(b)));
  return files.map((file) => ({
    file,
    data: YAML.parse(readFileSync(join(questionsDir, file), "utf8")),
  }));
}

// Iterating
/** Every action in the bank, with where it came from. */
export function* allActions(bank) {
  for (const { file, data } of bank) {
    for (const a of data.files ?? []) yield { file, domain: data.domain, owner: `${data.domain} (base files)`, action: a };
    for (const a of data.hooks ?? []) yield { file, domain: data.domain, owner: `${data.domain} (always-on hooks)`, action: a };
    for (const a of data.denies ?? []) yield { file, domain: data.domain, owner: `${data.domain} (always-on denials)`, action: a };
    for (const q of data.questions ?? []) {
      for (const o of q.options) {
        for (const a of o.actions) yield { file, domain: data.domain, owner: `${q.id}=${o.value}`, action: a };
      }
    }
  }
}

export function* allQuestions(bank) {
  for (const { file, data } of bank) {
    for (const q of data.questions ?? []) yield { file, domain: data.domain, data, q };
  }
}
