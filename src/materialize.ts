// Engine: writes a Plan to disk, onto whatever create-next-app left in `dir`. The last step of the
// engine; cli.ts calls it after buildPlan(), the agent adapter decides where hooks and rules land.

// Modules
import { chmod, mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import type { AgentAdapter } from "./adapters/types.js";
import { renderCheckScripts, renderCiWorkflow, renderDecisionsJson, renderDecisionsMd, renderEnvExample, renderEnvTs, renderLintStaged, type RunMeta } from "./aggregate.js";
import { deepMerge, type Plan } from "./apply.js";
import { missingTemplates, renderTemplate, templateVars } from "./templates.js";
import type { Bank, RunState } from "./types.js";

// Writing the plan
export interface MaterializeResult {
  written: string[];
  skippedMissingTemplates: string[];
}

export async function materialize(dir: string, bank: Bank, run: RunState, plan: Plan, meta: RunMeta, agent: AgentAdapter): Promise<MaterializeResult> {
  const vars = templateVars(meta, agent.context.words);
  const written: string[] = [];
  const write = async (rel: string, content: string, executable = false) => {
    const abs = join(dir, rel);
    await mkdir(dirname(abs), { recursive: true });
    await writeFile(abs, content);
    if (executable) await chmod(abs, 0o755);
    written.push(rel);
  };

  // 1. Templated files. Missing templates are reported, not fatal: the run still produces a
  //    coherent project and DECISIONS.md says what is missing.
  const wanted = [...plan.files.values()].map((f) => f.template).concat(plan.hooks.map((h) => h.script));
  const missing = new Set(await missingTemplates(wanted));
  for (const f of plan.files.values()) {
    if (missing.has(f.template)) continue;
    await write(f.path, await renderTemplate(f.template, vars));
  }
  // Hooks and denials go through the enforcement adapter. buildPlan already moved what the agent's
  //    capability row cannot run to plan.unenforced, and DECISIONS.md records it; nothing is dropped here.
  const installedHooks = plan.hooks.filter((h) => !missing.has(h.script) && agent.enforcement.hookScriptPath(h.script) !== null);
  for (const h of installedHooks) await write(agent.enforcement.hookScriptPath(h.script)!, await renderTemplate(h.script, vars), true);
  const denyRules = plan.denies.map((d) => d.rule);
  const jsonMerges = new Map(plan.jsonMerges);
  for (const [path, patch] of agent.enforcement.settingsMerges(installedHooks, denyRules)) jsonMerges.set(path, [...(jsonMerges.get(path) ?? []), patch]);
  for (const [path, file] of (await agent.enforcement.files?.(installedHooks, denyRules, vars)) ?? []) await write(path, file.content, file.executable ?? false);

  // 2. JSON merges (config fragments the base created, and the agent's settings file).
  for (const [rel, patches] of jsonMerges) {
    const abs = join(dir, rel);
    let current: Record<string, unknown> = {};
    try {
      current = JSON.parse(await readFile(abs, "utf8"));
    } catch {
      /* new file */
    }
    for (const p of patches) current = deepMerge(current, p);
    await write(rel, JSON.stringify(current, null, 2) + "\n");
  }

  // 3. package.json: scripts and dependencies (versions resolved by npm install later).
  const pkgPath = join(dir, "package.json");
  let pkg: Record<string, unknown> = { name: meta.name, private: true, version: "0.1.0", scripts: {}, dependencies: {}, devDependencies: {} };
  try {
    pkg = JSON.parse(await readFile(pkgPath, "utf8"));
  } catch {
    /* no scaffold ran (dry run or test) */
  }
  const scripts = { ...((pkg.scripts as Record<string, string>) ?? {}), ...Object.fromEntries(plan.scripts), ...renderCheckScripts(plan) };
  const deps = { ...((pkg.dependencies as Record<string, string>) ?? {}) };
  const devDeps = { ...((pkg.devDependencies as Record<string, string>) ?? {}) };
  for (const [name, { dev }] of plan.dependencies) {
    if (deps[name] || devDeps[name]) continue;
    (dev ? devDeps : deps)[name] = PINNED[name] ?? "latest";
  }
  // create-next-app pins @types/node to ^20, which conflicts with current vitest. Lift it.
  if (devDeps["@types/node"]) devDeps["@types/node"] = "^22";
  await write("package.json", JSON.stringify({ ...pkg, scripts, dependencies: sortKeys(deps), devDependencies: sortKeys(devDeps) }, null, 2) + "\n");

  // 3b. Tool ignore files the checks need. Not templates: they depend on which checks exist.
  await write(".prettierignore", ["node_modules", ".next", "out", "build", "dist", "drizzle", "storybook-static", "test-results", "playwright-report", "next-env.d.ts", "package-lock.json", ...agent.context.ignore, "public/openapi.json", ""].join("\n"));
  if (plan.checks.has("secrets")) await write(".secretlintignore", ["node_modules", ".next", ".env.example", "package-lock.json", "drizzle", ""].join("\n"));

  // 4. Aggregates. The context writer decides which files carry the rules (the agent's own rules
  //    file, with AGENTS.md for every other agent); create-next-app's own AGENTS.md notes are kept below ours.
  let scaffoldAgents = "";
  try {
    scaffoldAgents = await readFile(join(dir, "AGENTS.md"), "utf8");
  } catch {
    /* none */
  }
  for (const [path, content] of agent.context.files(plan, scaffoldAgents)) await write(path, content);
  await write("DECISIONS.md", renderDecisionsMd(bank, run, plan, meta, agent.context) + renderMissingSection(missing, agent.context.words.generator));
  await write("decisions.json", renderDecisionsJson(bank, run, meta));
  await write(".env.example", renderEnvExample(plan));
  await write("lib/env.ts", renderEnvTs(plan, agent.context.words.generator));
  if (plan.files.has(".github/workflows/ci.yml") || run.decisions.get("do.ci")?.value === "github-actions") {
    await write(".github/workflows/ci.yml", renderCiWorkflow(plan, { postgres: run.decisions.get("pe.database")?.value === "postgres", generator: agent.context.words.generator }));
  }
  if (run.decisions.get("do.precommit")?.value === "husky") await write(".lintstagedrc.json", renderLintStaged(plan));

  return { written, skippedMissingTemplates: [...missing].sort() };
}

// Pinned versions
/**
 * Versions chosen on purpose instead of "latest": the major a fresh scaffold is verified against.
 * Vitest 3 and 4 pull tinypool and @vitest/mocker releases with critical advisories, so the
 * always-on `npm audit --audit-level=high` gate failed on every scaffold until 5 (D20). Review
 * when a fresh scaffold fails `check:audit` or `check:unit`.
 */
const PINNED: Record<string, string> = {
  vitest: "^5",
  "@vitest/coverage-v8": "^5",
};

// DECISIONS.md tail sections
function renderMissingSection(missing: Set<string>, generator: string): string {
  if (!missing.size) return "";
  return ["## Not yet generated", "", `These templates are not part of this version of ${generator} yet. The decisions above still hold; create the files by hand or wait for an update.`, "", ...[...missing].sort().map((m) => `- \`${m}\``), ""].join("\n");
}

function sortKeys<T extends Record<string, unknown>>(o: T): T {
  return Object.fromEntries(Object.entries(o).sort(([a], [b]) => a.localeCompare(b))) as T;
}
