// Tests: the adapter seam. The registry behind --agent, the capability row per adapter, the
// degradation rule in buildPlan, and the boundary: no core file knows Claude Code exists.

// Modules
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { renderDecisionsMd } from "../src/aggregate.js";
import { buildPlan } from "../src/apply.js";
import { loadBank } from "../src/bank.js";
import { claudeCodeAgent } from "../src/adapters/claude-code/index.js";
import { AGENT_NAMES, agentByName } from "../src/adapters/index.js";
import { noAgent } from "../src/adapters/none.js";
import { ALL_CAPABILITIES, NO_CAPABILITIES, type Capabilities } from "../src/adapters/types.js";
import { createRun, finalize } from "../src/resolve.js";

const bank = await loadBank({ words: claudeCodeAgent.context.words });
const meta = { name: "demo", idea: "a marketplace for fine-tuned models", depth: "standard", model: "offline", createdAt: "2026-12-09" };

describe("the registry behind --agent", () => {
  it("knows the five agents, claude first", () => {
    expect(AGENT_NAMES[0]).toBe("claude");
    expect(agentByName("claude").name).toBe("claude-code");
  });

  it("refuses an unknown agent and names the valid ones", () => {
    expect(() => agentByName("cursor")).toThrow(/cursor.*claude.*grok/s);
  });

  it("gives Claude Code the full capability row and the null adapter none of it", () => {
    expect(agentByName("claude").capabilities).toEqual(ALL_CAPABILITIES);
    expect(noAgent.capabilities).toEqual(NO_CAPABILITIES);
    expect(noAgent.enforcement.hookScriptPath("x")).toBeNull();
    expect(noAgent.handoff.command("prompt", { build: false })).toBeNull();
  });
});

describe("the degradation rule: blocked becomes gate plus a rule on an agent that cannot block", () => {
  const run = finalize(bank, createRun(bank));

  it("changes nothing for an agent with the full row", () => {
    const plain = buildPlan(bank, run);
    const full = buildPlan(bank, run, ALL_CAPABILITIES);
    expect(full.hooks).toEqual(plain.hooks);
    expect(full.denies).toEqual(plain.denies);
    expect(full.unenforced).toEqual({ hooks: [], denies: [] });
    expect(full.rules).toEqual(plain.rules);
  });

  it("moves every hook and denial to unenforced for an agent with no row, and says so as a rule and a note", () => {
    const plan = buildPlan(bank, run, NO_CAPABILITIES);
    expect(plan.hooks).toEqual([]);
    expect(plan.denies).toEqual([]);
    expect(plan.unenforced.hooks.map((h) => h.script)).toContain("hook-protect-secrets");
    expect(plan.unenforced.denies.map((d) => d.rule)).toContain("Edit(./.claude/settings.json)");
    const security = plan.rules.get("Security") ?? [];
    expect(security.some((r) => r.includes("hook-protect-secrets") && /not enforced|cannot/i.test(r))).toBe(true);
    // The Stop hook is a chosen option's action; its owner gets the note that DECISIONS.md prints.
    const stop = plan.unenforced.hooks.find((h) => h.event === "Stop")!;
    expect(plan.notes.get(stop.owner)?.some((n) => n.includes(stop.script))).toBe(true);
  });

  it("keeps what the agent can do and degrades only the rest", () => {
    const caps: Capabilities = { blockToolCall: true, denyPermission: false, stopHook: false, headless: false };
    const plan = buildPlan(bank, run, caps);
    expect(plan.hooks.every((h) => h.event === "PreToolUse" || h.event === "PostToolUse")).toBe(true);
    expect(plan.hooks.some((h) => h.script === "hook-protect-secrets")).toBe(true);
    expect(plan.unenforced.hooks.map((h) => h.event)).toEqual(["Stop"]);
    expect(plan.denies).toEqual([]);
    expect(plan.unenforced.denies.length).toBeGreaterThan(0);
  });

  it("DECISIONS.md records the degraded verifier in words", () => {
    const plan = buildPlan(bank, run, NO_CAPABILITIES);
    const md = renderDecisionsMd(bank, run, plan, meta, noAgent.context);
    expect(md).toContain("## Not enforced by this agent");
    expect(md).toContain("hook-protect-secrets");
    expect(md).toMatch(/Verifier: blocked, held as gate on this agent/);
    const full = renderDecisionsMd(bank, run, buildPlan(bank, run, ALL_CAPABILITIES), meta, noAgent.context);
    expect(full).not.toContain("## Not enforced by this agent");
    expect(full).not.toMatch(/held as gate/);
  });
});

describe("the core knows no agent", () => {
  const run = finalize(bank, createRun(bank));

  it("no engine file imports the Claude Code adapter or names its files", async () => {
    const src = join(import.meta.dirname, "../src");
    const core = (await readdir(src)).filter((f) => f.endsWith(".ts") && f !== "cli.ts");
    expect(core.length).toBeGreaterThan(5);
    for (const f of core) {
      const text = await readFile(join(src, f), "utf8");
      expect(text, f).not.toMatch(/adapters\/claude-code/);
      expect(text, f).not.toMatch(/CLAUDE\.md|\.claude\/|claude -p|claudeCode/);
    }
  });

  it("the null adapter's context writer names its own rules file and no other", () => {
    const files = noAgent.context.files(buildPlan(bank, run, NO_CAPABILITIES), "");
    expect([...files.keys()]).toEqual(["AGENTS.md"]);
    expect(noAgent.context.words.rulesFile).toBe("AGENTS.md");
  });
});
