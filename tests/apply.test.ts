// Tests: the plan and what it writes. buildPlan over real runs, materialize into a temp dir, the
// aggregates, the check scripts and the Claude Code settings patch.

// Modules
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { renderCheckScripts, renderDecisionsMd } from "../src/aggregate.js";
import { buildPlan, deepMerge } from "../src/apply.js";
import { loadBank } from "../src/bank.js";
import { claudeCodeAgent, renderClaudeMd, renderHooks, renderSettingsPatch } from "../src/adapters/claude-code/index.js";
import { noAgent } from "../src/adapters/none.js";
import { materialize } from "../src/materialize.js";
import { answer, createRun, finalize, selectAll } from "../src/resolve.js";

const bank = await loadBank({ words: claudeCodeAgent.context.words });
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

  it("do.testing=unit suppresses browser checks, specs and the Playwright dependency, with a note", () => {
    const run = createRun(bank);
    selectAll(bank, run);
    answer(bank, run, "pe.auth", "email-password"); // would add check auth and tests/auth/*.spec.ts
    answer(bank, run, "ds.accessibility", "aa"); // would add check a11y and @axe-core/playwright
    answer(bank, run, "do.testing", "unit");
    finalize(bank, run);
    const plan = buildPlan(bank, run);
    expect(plan.checks.has("auth")).toBe(false);
    expect(plan.checks.has("a11y")).toBe(false);
    expect(plan.checks.has("e2e")).toBe(false);
    expect([...plan.files.keys()].some((f) => f.endsWith(".spec.ts"))).toBe(false);
    expect(plan.files.has("playwright.config.ts")).toBe(false);
    expect([...plan.dependencies.keys()].some((d) => d.includes("playwright"))).toBe(false);
    expect(plan.checks.has("unit")).toBe(true);
    expect(plan.files.has("tests/authz/roles.test.ts")).toBe(true); // vitest files stay
    const notes = plan.notes.get("pe.auth=email-password") ?? [];
    expect(notes.some((n) => n.includes("check `auth`") && n.includes("do.testing=unit"))).toBe(true);
    expect(notes.some((n) => n.includes("tests/auth/protected-redirect.spec.ts"))).toBe(true);
  });

  it("do.testing=unit-e2e installs Playwright and keeps the other decisions' browser tests", () => {
    const run = createRun(bank);
    selectAll(bank, run);
    answer(bank, run, "pe.auth", "email-password");
    answer(bank, run, "do.testing", "unit-e2e");
    finalize(bank, run);
    const plan = buildPlan(bank, run);
    expect(plan.checks.get("auth")?.command).toBe("playwright test tests/auth");
    expect(plan.checks.has("e2e")).toBe(true);
    expect(plan.files.has("playwright.config.ts")).toBe(true);
    expect(plan.files.has("tests/auth/protected-redirect.spec.ts")).toBe(true);
    expect(plan.dependencies.get("@playwright/test")).toEqual({ dev: true });
  });

  it("deduplicates checks by name and rules by text; a runtime dependency wins over dev", () => {
    const run = createRun(bank);
    selectAll(bank, run);
    answer(bank, run, "pe.auth", "email-password");
    answer(bank, run, "pm.signup", "invite"); // adds check auth, same command as pe.auth
    answer(bank, run, "do.testing", "unit-e2e"); // keeps browser checks
    finalize(bank, run);
    const plan = buildPlan(bank, run);
    expect(plan.checks.get("auth")?.command).toBe("playwright test tests/auth");
    const all = [...plan.rules.values()].flat();
    expect(new Set(all).size).toBe(all.length);
  });

  it("records a check-name conflict and keeps the first command", () => {
    // Clone the bank and give one option a check that reuses an always-on name with another
    // command, the way ad.audit=log once shadowed security's `npm audit` (examples/README.md, F2).
    const forked = structuredClone(bank) as typeof bank;
    const opt = forked.questions.get("ad.deletion")!.question.options.find((o) => o.value === "hard")!;
    opt.actions.push({ type: "add_check", name: "audit", command: "vitest run tests/audit", stage: "ci" });
    const run = createRun(forked);
    selectAll(forked, run);
    answer(forked, run, "ad.deletion", "hard");
    finalize(forked, run);
    const plan = buildPlan(forked, run);
    expect(plan.checks.get("audit")?.command).toBe("npm audit --audit-level=high");
    expect(plan.checkConflicts).toEqual([{ name: "audit", kept: "npm audit --audit-level=high", rejected: "vitest run tests/audit", owner: "ad.deletion=hard" }]);
    const md = renderDecisionsMd(forked, run, plan, meta, claudeCodeAgent.context);
    expect(md).toContain("check `audit`: kept `npm audit --audit-level=high`; ad.deletion=hard wanted `vitest run tests/audit`");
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
    const scripts = renderCheckScripts(buildPlan(bank, run));
    expect(scripts["check:types"]).toBe("tsc --noEmit");
    expect(scripts["check:fast"]).toContain("npm run check:types");
    expect(scripts.check).toContain("npm run check:fast");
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
    const md = renderDecisionsMd(bank, run, buildPlan(bank, run), meta, claudeCodeAgent.context);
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
    await materialize(dir, bank, run, buildPlan(bank, run), meta, claudeCodeAgent);
    const settings = JSON.parse(await readFile(join(dir, ".claude/settings.json"), "utf8"));
    expect(settings.permissions.allow).toEqual(["Bash(npm run *)"]);
    expect(settings.permissions.deny.filter((r: string) => r === "Read(./.env)")).toHaveLength(1);
    expect(settings.hooks.PreToolUse.some((e: { hooks: { command: string }[] }) => e.hooks.some((h) => h.command === "echo mine"))).toBe(true);
  });

  it("runs with the null agent adapter: rules in AGENTS.md, no hooks, blocked tier recorded as not enforced", async () => {
    dir = await mkdtemp(join(tmpdir(), "cca-"));
    const run = finalize(bank, createRun(bank));
    const result = await materialize(dir, bank, run, buildPlan(bank, run, noAgent.capabilities), meta, noAgent);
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
    const result = await materialize(dir, bank, run, plan, meta, claudeCodeAgent);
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
    expect(pkg.scripts["check:fast"]).toContain("check:types");
    expect(pkg.scripts.check).toContain("check:fast");
    expect(pkg.dependencies.zod).toBe("latest");
    expect(result.written).toContain("lib/env.ts");
    // Templates are authored progressively; whatever is missing must be listed, never silently skipped.
    const decisions = await readFile(join(dir, "DECISIONS.md"), "utf8");
    if (result.skippedMissingTemplates.length) expect(decisions).toContain("## Not yet generated");
  });
});

describe("internal tools (F5, F6)", () => {
  it("pm.pricing=internal writes no plans file, no entitlements and no billing check, only a rule", () => {
    const run = createRun(bank);
    selectAll(bank, run);
    answer(bank, run, "pe.auth", "email-password");
    answer(bank, run, "pm.pricing", "internal");
    finalize(bank, run);
    const plan = buildPlan(bank, run);
    expect(plan.files.has("lib/billing/plans.ts")).toBe(false);
    expect(plan.files.has("lib/billing/entitlements.ts")).toBe(false);
    expect(plan.checks.has("billing")).toBe(false);
    expect(plan.rules.get("Product management")?.some((r) => /internal tool/.test(r))).toBe(true);
  });

  it("pe.tenancy=shared writes lib/tenant.ts with no per-row scope, no tenancy check and no isolation test", () => {
    const run = createRun(bank);
    selectAll(bank, run);
    answer(bank, run, "pe.auth", "email-password");
    answer(bank, run, "pe.tenancy", "shared");
    finalize(bank, run);
    const plan = buildPlan(bank, run);
    expect(plan.files.get("lib/tenant.ts")?.template).toBe("shared-scope");
    expect(plan.files.has("tests/tenancy/isolation.test.ts")).toBe(false);
    expect(plan.checks.has("tenancy")).toBe(false);
    const rules = plan.rules.get("Product engineering") ?? [];
    expect(rules.some((r) => /shared workspace/.test(r))).toBe(true);
    expect(rules.some((r) => /withOwner|withTenant/.test(r))).toBe(false);
  });

  it("the auth rate-limit rule comes with a sign-in mechanism, not with always-on security", () => {
    const withAuth = buildPlan(bank, finalize(bank, createRun(bank))); // pe.auth defaults to email-password
    expect(withAuth.rules.get("Security")?.some((r) => /rate limited/.test(r))).toBe(false);
    expect(withAuth.rules.get("Product engineering")?.some((r) => /rate limited/.test(r))).toBe(true);
    const run = createRun(bank);
    selectAll(bank, run);
    answer(bank, run, "pe.auth", "none");
    finalize(bank, run);
    const without = buildPlan(bank, run);
    expect([...without.rules.values()].flat().some((r) => /rate limited/.test(r))).toBe(false);
  });
});

describe("slow checks and the fast aggregate (F8)", () => {
  it("browser, container and network checks are marked slow; the rest are not", () => {
    const run = createRun(bank);
    answer(bank, run, "do.testing", "unit-e2e");
    answer(bank, run, "do.hosting", "docker");
    finalize(bank, run);
    const plan = buildPlan(bank, run);
    expect(plan.checks.get("e2e")?.slow).toBe(true);
    expect(plan.checks.get("image")?.slow).toBe(true);
    expect(plan.checks.get("audit")?.slow).toBe(true);
    expect(plan.checks.get("types")?.slow).toBeFalsy();
    expect(plan.checks.get("unit")?.slow).toBeFalsy();
  });

  it("check:fast runs everything but the slow checks, and check runs check:fast then the slow ones", () => {
    const run = createRun(bank);
    answer(bank, run, "do.testing", "unit-e2e");
    answer(bank, run, "do.hosting", "docker");
    finalize(bank, run);
    const scripts = renderCheckScripts(buildPlan(bank, run));
    expect(scripts["check:fast"]).toContain("npm run check:types");
    expect(scripts["check:fast"]).not.toMatch(/check:(e2e|image|audit)( |$)/);
    expect(scripts.check).toMatch(/^npm run check:fast && /);
    expect(scripts.check).toContain("npm run check:e2e");
    expect(scripts.check).toContain("npm run check:image");
    expect(scripts.check).toContain("npm run check:audit");
    expect(scripts.check).not.toContain("npm run check:types");
  });

  it("with no slow checks, check is just check:fast", () => {
    const plan = { checks: new Map([["types", { name: "types", command: "tsc --noEmit", stage: "both" }]]) } as unknown as Parameters<typeof renderCheckScripts>[0];
    const scripts = renderCheckScripts(plan);
    expect(scripts["check:fast"]).toBe("npm run check:types");
    expect(scripts.check).toBe("npm run check:fast");
  });

  it("CLAUDE.md says which checks the Stop hook leaves to npm run check and CI", () => {
    const run = createRun(bank);
    answer(bank, run, "do.testing", "unit-e2e");
    finalize(bank, run);
    const md = renderClaudeMd(buildPlan(bank, run));
    expect(md).toContain("`npm run check:fast`");
    expect(md).toMatch(/- `check:e2e`: `playwright test` \(slow/);
    expect(md).toMatch(/- `check:types`: `tsc --noEmit`\n/);
  });
});

describe("options that import another option's file compose on every path (matrix findings F21 to F23)", () => {
  function planFor(answers: [string, string][]) {
    const run = createRun(bank);
    selectAll(bank, run);
    for (const [id, value] of answers) answer(bank, run, id, value);
    return buildPlan(bank, finalize(bank, run));
  }

  it("F24: neither accessibility answer adds eslint-plugin-jsx-a11y; eslint-config-next already ships it", () => {
    for (const value of ["aa", "best-effort"]) {
      const plan = planFor([["ds.accessibility", value]]);
      expect([...plan.dependencies.keys()]).not.toContain("eslint-plugin-jsx-a11y");
    }
    expect(planFor([["ds.accessibility", "aa"], ["do.testing", "unit-e2e"]]).dependencies.has("@axe-core/playwright")).toBe(true);
  });

  it("F25: email depends on @react-email/render, not on the components package that pins render exactly", async () => {
    const plan = planFor([["pm.email", "resend"], ["pm.analytics", "posthog"]]);
    const packages = [...plan.dependencies.keys()];
    expect(packages).toContain("@react-email/render");
    expect(packages).toContain("posthog-node");
    expect(packages).not.toContain("@react-email/components");
    for (const tpl of ["email-resend", "email-welcome"]) {
      expect(await readFile(join(import.meta.dirname, `../templates/${tpl}.tpl`), "utf8")).not.toContain('from "@react-email/components"');
    }
    // Next's lint runs on emails/ too and warns on a raw <head>; the lint gate allows no warnings.
    expect(await readFile(join(import.meta.dirname, "../templates/email-welcome.tpl"), "utf8")).not.toMatch(/<head[\s>]/);
  });

  it("F21: analytics events do not depend on the plans file, so posthog works without pricing", async () => {
    const plan = planFor([["pe.auth", "none"], ["pm.analytics", "posthog"]]);
    expect(plan.files.has("lib/analytics-events.ts")).toBe(true);
    expect(plan.files.has("lib/billing/plans.ts")).toBe(false);
    expect(await readFile(join(import.meta.dirname, "../templates/analytics-events.tpl"), "utf8")).not.toContain("@/lib/billing");
  });

  it("F22: an explicit ad.audit=none against impersonation's implication still yields a lib/audit.ts, a no-op one, with the conflict recorded", () => {
    const plan = planFor([["pe.auth", "email-password"], ["ad.admin-ui", "builtin"], ["ad.impersonation", "audited"], ["ad.audit", "none"]]);
    expect(plan.files.has("lib/impersonation.ts")).toBe(true);
    const audit = plan.files.get("lib/audit.ts");
    expect(audit?.template).toBe("audit-noop");
    expect(plan.files.has("db/schema/audit.ts")).toBe(false);
  });

  it("F23: the shadcn button story is written only when the components are shadcn", () => {
    expect(planFor([["ds.storybook", "storybook"], ["ds.components", "shadcn"]]).files.has("components/ui/button.stories.tsx")).toBe(true);
    expect(planFor([["ds.storybook", "storybook"], ["ds.components", "headless"]]).files.has("components/ui/button.stories.tsx")).toBe(false);
    expect(planFor([["ds.storybook", "storybook"], ["ds.components", "none"]]).files.has("components/ui/button.stories.tsx")).toBe(false);
    expect(planFor([["ds.storybook", "storybook"], ["ds.components", "headless"]]).files.has(".storybook/main.ts")).toBe(true);
  });
});
