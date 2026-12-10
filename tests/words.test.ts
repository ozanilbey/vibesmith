// Tests: agent words. The bank and the templates name no agent's files; {{rulesFile}}, {{skillsDir}},
// {{settingsFile}}, {{hooksDir}}, {{agent}} and {{generator}} are filled from the adapter's words at
// load and render time, so the same bank serves every agent (docs/roadmap-core.md, phase 2).

// Modules
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { claudeCodeAgent } from "../src/adapters/claude-code/index.js";
import { noAgent } from "../src/adapters/none.js";
import { buildPlan } from "../src/apply.js";
import { loadBank } from "../src/bank.js";
import { materialize } from "../src/materialize.js";
import { createRun, finalize } from "../src/resolve.js";
import { renderTemplate, templateVars } from "../src/templates.js";
import { CLAUDE_WORDS } from "../scripts/lib.mjs";

const meta = { name: "demo", idea: "a marketplace for fine-tuned models", depth: "standard", model: "offline", createdAt: "2026-12-09" };

/** Every string in a bank, for the no-placeholder check. */
function strings(value: unknown, out: string[] = []): string[] {
  if (typeof value === "string") out.push(value);
  else if (Array.isArray(value)) for (const v of value) strings(v, out);
  else if (value && typeof value === "object") for (const v of Object.values(value as Record<string, unknown>)) strings(v, out);
  return out;
}

describe("the bank is filled with the agent's words at load time", () => {
  it("names Claude Code's files for Claude Code and generic ones for the null agent", async () => {
    const claude = await loadBank({ words: claudeCodeAgent.context.words });
    const none = await loadBank({ words: noAgent.context.words });
    const base = (bank: typeof claude) => bank.domains.find((d) => d.domain === "base")!;
    expect(base(claude).files!.map((f) => f.path)).toContain(".claude/skills/revisit-decision/SKILL.md");
    expect(base(none).files!.map((f) => f.path)).toContain(".agents/skills/revisit-decision/SKILL.md");
    expect(base(claude).denies!.map((d) => d.rule)).toContain("Edit(./.claude/settings.json)");
    expect(base(none).denies!.map((d) => d.rule)).toContain("Edit(./.agents/hooks.json)");
    expect(base(claude).rules!.some((r) => r.startsWith("Read CLAUDE.md and DECISIONS.md"))).toBe(true);
    expect(base(none).rules!.some((r) => r.startsWith("Read AGENTS.md and DECISIONS.md"))).toBe(true);
  });

  it("leaves no placeholder and no Claude Code name anywhere in the null agent's bank", async () => {
    const none = await loadBank({ words: noAgent.context.words });
    const all = strings(none.domains);
    // {{name}} and {{idea}} are the run's variables, filled per project; everything else must be a word.
    expect(all.filter((s) => /\{\{(?!name\}\}|idea\}\})\w+\}\}/.test(s))).toEqual([]);
    expect(all.filter((s) => /claude/i.test(s))).toEqual([]);
  });

  it("the raw bank, loaded without words, keeps its placeholders for the docs build", async () => {
    const raw = await loadBank();
    expect(strings(raw.domains).some((s) => s.includes("{{skillsDir}}"))).toBe(true);
  });
});

describe("templates take the same words", () => {
  it("renders a hook for the agent's own paths and names no other agent", async () => {
    const vars = templateVars(meta, { ...noAgent.context.words, agent: "Some Agent", settingsFile: ".some/hooks.json", hooksDir: ".some/hooks" });
    const gates = await renderTemplate("hook-protect-gates", vars);
    expect(gates).not.toMatch(/\{\{\w+\}\}/);
    expect(gates).toContain(".some/hooks.json");
    // CLAUDE_PROJECT_DIR is the hook protocol's variable (every agent's shim sets it); nothing else may name Claude.
    expect(gates.replace(/CLAUDE_PROJECT_DIR/g, "")).not.toMatch(/claude/i);
    const skill = await renderTemplate("skill-revisit-decision", vars);
    expect(skill).not.toMatch(/claude/i);
    expect(skill).toContain("AGENTS.md");
  });

  it("the Claude Code words render the hooks exactly as before", async () => {
    const gates = await renderTemplate("hook-protect-gates", templateVars(meta, claudeCodeAgent.context.words));
    expect(gates).toContain("Claude Code PreToolUse hook");
    expect(gates).toContain(".claude/settings.json");
    expect(gates).toContain("Created by create-claude-app");
  });

  it("the example tools carry the same Claude Code words as the adapter", () => {
    expect(CLAUDE_WORDS).toEqual(claudeCodeAgent.context.words);
  });
});

describe("a generated project for the null agent names no Claude Code file", () => {
  let dir: string;
  afterEach(async () => dir && rm(dir, { recursive: true, force: true }));

  it("writes the skill under .agents/skills and rules that point at AGENTS.md", async () => {
    dir = await mkdtemp(join(tmpdir(), "cca-words-"));
    const bank = await loadBank({ words: noAgent.context.words });
    const run = finalize(bank, createRun(bank));
    const result = await materialize(dir, bank, run, buildPlan(bank, run, noAgent.capabilities), meta, noAgent);
    expect(result.written).toContain(".agents/skills/revisit-decision/SKILL.md");
    expect(result.written.some((f) => f.startsWith(".claude/"))).toBe(false);
    const agents = await readFile(join(dir, "AGENTS.md"), "utf8");
    expect(agents).toContain("Read AGENTS.md and DECISIONS.md");
    expect(agents).not.toMatch(/claude/i);
    const decisions = await readFile(join(dir, "DECISIONS.md"), "utf8");
    expect(decisions).not.toMatch(/claude/i);
  });
});
