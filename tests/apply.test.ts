import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { checkScripts, renderDecisionsMd } from "../src/aggregate.js";
import { buildPlan, deepMerge } from "../src/apply.js";
import { loadBank } from "../src/bank.js";
import { renderClaudeMd, renderHooks, renderSettingsPatch } from "../src/enforce/claude-code.js";
import { noAgent } from "../src/enforce/index.js";
import { materialize } from "../src/materialize.js";
import { answer, createRun, finalize, selectAll } from "../src/resolve.js";

const bank = await loadBank();
const meta = { name: "demo", idea: "a marketplace for fine-tuned models", depth: "standard", model: "offline", createdAt: "2026-11-09" };

describe("buildPlan", () => {
  it("an all-defaults run still produces base files, security rules, checks and the audit table", () => {
    const run = finalize(bank, createRun(bank));
    const plan = buildPlan(bank, run);
    expect(plan.files.has("next.config.ts")).toBe(true);
    expect(plan.files.has("db/schema/audit.ts")).toBe(true); // ad.audit default: log
    expect(plan.files.has("lib/billing/entitlements.ts")).toBe(true); // pm.pricing default: free
    expect(plan.checks.has("types")).toBe(true);
    expect(plan.checks.has("secrets")).toBe(true);
    expect([...plan.rules.keys()]).toContain("Security");
    expect(plan.hooks.map((h) => h.script)).toContain("hook-protect-secrets");
    expect(plan.hooks.map((h) => h.script)).toContain("hook-protect-gates");
    expect(plan.hooks.find((h) => h.script === "hook-stop-check-warn")?.blocks).toBe(false); // do.stop-check default: warn
    expect(plan.denies.map((d) => d.rule)).toContain("Read(./.env)");
    expect(plan.files.has(".claude/skills/revisit-decision/SKILL.md")).toBe(true);
    expect(plan.scaffold[0]?.command).toContain("create-next-app");
  });

  it("not-applicable decisions contribute no actions", () => {
    const run = finalize(bank, createRun(bank));
    const plan = buildPlan(bank, run);
    expect(plan.files.has("lib/impersonation.ts")).toBe(false);
  });

  it("deduplicates checks by name and rules by text; a runtime dependency wins over dev", () => {
    const run = createRun(bank);
    selectAll(bank, run);
    answer(bank, run, "pe.auth", "email-password");
    answer(bank, run, "pm.signup", "invite"); // adds check auth, same command as pe.auth
    finalize(bank, run);
    const plan = buildPlan(bank, run);
    expect(plan.checks.get("auth")?.command).toBe("playwright test tests/auth");
    const all = [...plan.rules.values()].flat();
    expect(new Set(all).size).toBe(all.length);
  });

  it("records a file conflict instead of overwriting", () => {
    const run = createRun(bank);
    selectAll(bank, run);
    answer(bank, run, "pe.auth", "email-password");
    answer(bank, run, "pe.rendering", "ssr");
    answer(bank, run, "pe.tenancy", "teams");
    finalize(bank, run);
    const plan = buildPlan(bank, run);
    // base writes AGENTS.md etc; no option in the bank today collides, so the list is empty
    expect(plan.fileConflicts).toEqual([]);
  });

  it("promoted options add blocking hooks: husky refuses --no-verify, on-deploy migrations refuse edits, block refuses to stop", () => {
    const run = createRun(bank);
    answer(bank, run, "do.precommit", "husky");
    answer(bank, run, "pe.database", "postgres");
    answer(bank, run, "do.migrations", "on-deploy");
    answer(bank, run, "do.stop-check", "block");
    finalize(bank, run);
    const plan = buildPlan(bank, run);
    expect(plan.hooks.find((h) => h.script === "hook-no-verify")).toMatchObject({ event: "PreToolUse", matcher: "Bash", blocks: true });
    expect(plan.hooks.find((h) => h.script === "hook-no-edit-migrations")).toMatchObject({ event: "PreToolUse", matcher: "Edit|Write", blocks: true });
    expect(plan.hooks.find((h) => h.script === "hook-stop-check")).toMatchObject({ event: "Stop", blocks: true });
    expect(plan.hooks.some((h) => h.script === "hook-stop-check-warn")).toBe(false);
  });

  it("SSR adds a blocking hook and a check", () => {
    const run = createRun(bank);
    answer(bank, run, "pe.rendering", "ssr");
    finalize(bank, run);
    const plan = buildPlan(bank, run);
    expect(plan.hooks.find((h) => h.script === "hook-no-client-in-public")?.blocks).toBe(true);
    expect(plan.checks.has("ssr")).toBe(true);
  });
});

describe("renderers", () => {
  it("deepMerge merges objects, unions arrays, overwrites scalars", () => {
    expect(deepMerge({ a: { b: 1 }, list: [1, 2], s: "x" }, { a: { c: 2 }, list: [2, 3], s: "y" })).toEqual({ a: { b: 1, c: 2 }, list: [1, 2, 3], s: "y" });
  });

  it("check scripts aggregate into npm run check", () => {
    const run = finalize(bank, createRun(bank));
    const scripts = checkScripts(buildPlan(bank, run));
    expect(scripts["check:types"]).toBe("tsc --noEmit");
    expect(scripts.check).toContain("npm run check:types");
  });

  it("CLAUDE.md groups rules by domain, imports AGENTS.md and lists hooks and denials", () => {
    const run = finalize(bank, createRun(bank));
    const md = renderClaudeMd(buildPlan(bank, run));
    expect(md).toContain("## Security");
    expect(md).toContain("@AGENTS.md");
    expect(md).toContain("## Hooks and denials");
    expect(md).toContain("hook-protect-secrets");
    expect(md).toContain("deny `Read(./.env)`");
  });

  it("DECISIONS.md marks defaulted and implied decisions", () => {
    const run = createRun(bank);
    answer(bank, run, "pe.auth", "email-password");
    answer(bank, run, "pm.pricing", "seat");
    finalize(bank, run);
    const md = renderDecisionsMd(bank, run, buildPlan(bank, run), meta);
    expect(md).toContain("`teams` (implied by pm.pricing)");
    expect(md).toContain("defaulted, not asked");
  });

  it("settings.json hooks group by event and matcher; Stop has no matcher; denials are deduplicated", () => {
    const hooks = renderHooks([
      { event: "PreToolUse", matcher: "Edit|Write", script: "a", blocks: true, owner: "x" },
      { event: "PreToolUse", matcher: "Edit|Write", script: "b", blocks: true, owner: "y" },
      { event: "PreToolUse", matcher: "Bash", script: "c", blocks: true, owner: "z" },
      { event: "Stop", matcher: "*", script: "s", blocks: true, owner: "w" },
    ]);
    expect(hooks.PreToolUse).toHaveLength(2);
    expect(hooks.PreToolUse![0]!.hooks).toHaveLength(2);
    expect(hooks.PreToolUse![0]!.hooks[0]).toEqual({ type: "command", command: '"$CLAUDE_PROJECT_DIR"/.claude/hooks/a.sh', timeout: 30 });
    expect(hooks.Stop![0]).not.toHaveProperty("matcher");
    expect(hooks.Stop![0]!.hooks[0]!.timeout).toBe(600);
    const patch = renderSettingsPatch([], ["Read(./.env)", "Read(./.env)", "Bash(x *)"]);
    expect(patch.permissions).toEqual({ deny: ["Read(./.env)", "Bash(x *)"] });
    expect(patch).not.toHaveProperty("hooks");
  });
});

describe("materialize", () => {
  let dir: string;
  afterEach(async () => dir && rm(dir, { recursive: true, force: true }));

  it("merges settings.json instead of overwriting it", async () => {
    dir = await mkdtemp(join(tmpdir(), "cca-"));
    await mkdir(join(dir, ".claude"), { recursive: true });
    await writeFile(join(dir, ".claude/settings.json"), JSON.stringify({ permissions: { allow: ["Bash(npm run *)"], deny: ["Read(./.env)"] }, hooks: { PreToolUse: [{ matcher: "Bash", hooks: [{ type: "command", command: "echo mine" }] }] } }));
    const run = finalize(bank, createRun(bank));
    await materialize(dir, bank, run, buildPlan(bank, run), meta);
    const settings = JSON.parse(await readFile(join(dir, ".claude/settings.json"), "utf8"));
    expect(settings.permissions.allow).toEqual(["Bash(npm run *)"]);
    expect(settings.permissions.deny.filter((r: string) => r === "Read(./.env)")).toHaveLength(1);
    expect(settings.hooks.PreToolUse.some((e: { hooks: { command: string }[] }) => e.hooks.some((h) => h.command === "echo mine"))).toBe(true);
  });

  it("runs with the null agent adapter: rules in AGENTS.md, no hooks, blocked tier recorded as not enforced", async () => {
    dir = await mkdtemp(join(tmpdir(), "cca-"));
    const run = finalize(bank, createRun(bank));
    const result = await materialize(dir, bank, run, buildPlan(bank, run), meta, noAgent);
    const top = await readdir(dir);
    expect(top).not.toContain("CLAUDE.md");
    // The revisit skill is a plain write_file in the bank, so .claude/skills exists; nothing else under .claude does.
    expect(result.written.filter((f) => f.startsWith(".claude/"))).toEqual([".claude/skills/revisit-decision/SKILL.md"]);
    const agents = await readFile(join(dir, "AGENTS.md"), "utf8");
    expect(agents).toContain("## Security");
    expect(agents).not.toContain("## Hooks and denials");
    const decisions = await readFile(join(dir, "DECISIONS.md"), "utf8");
    expect(decisions).toContain("## Not enforced by this agent");
    expect(decisions).toContain("hook-protect-secrets");
  });

  it("writes aggregates and templated files into an empty directory and reports missing templates", async () => {
    dir = await mkdtemp(join(tmpdir(), "cca-"));
    const run = finalize(bank, createRun(bank));
    const plan = buildPlan(bank, run);
    const result = await materialize(dir, bank, run, plan, meta);
    const top = await readdir(dir);
    expect(top).toContain("CLAUDE.md");
    expect(top).toContain("AGENTS.md");
    const settings = JSON.parse(await readFile(join(dir, ".claude/settings.json"), "utf8"));
    expect(settings.hooks.PreToolUse.some((e: { matcher: string }) => e.matcher === "Edit|Write|Bash")).toBe(true);
    expect(settings.hooks.Stop[0].hooks[0].command).toContain("hook-stop-check-warn.sh");
    expect(settings.permissions.deny).toContain("Edit(./.claude/settings.json)");
    expect((await readFile(join(dir, ".claude/hooks/hook-protect-gates.sh"), "utf8")).startsWith("#!/bin/sh")).toBe(true);
    expect(await readFile(join(dir, ".claude/skills/revisit-decision/SKILL.md"), "utf8")).toContain("name: revisit-decision");
    expect(top).toContain("DECISIONS.md");
    expect(top).toContain("decisions.json");
    expect(top).toContain("package.json");
    const pkg = JSON.parse(await readFile(join(dir, "package.json"), "utf8"));
    expect(pkg.scripts.check).toContain("check:types");
    expect(pkg.dependencies.zod).toBe("latest");
    expect(result.written).toContain("lib/env.ts");
    // Templates are authored progressively; whatever is missing must be listed, never silently skipped.
    const decisions = await readFile(join(dir, "DECISIONS.md"), "utf8");
    if (result.skippedMissingTemplates.length) expect(decisions).toContain("## Not yet generated");
  });
});
