// Writes a Plan to disk. Assumes the scaffold (create-next-app) has already run in `dir`.
import { chmod, mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { checkScripts, renderAgentsMd, renderCiWorkflow, renderClaudeMd, renderDecisionsJson, renderDecisionsMd, renderEnvExample, renderEnvTs, renderLintStaged, type RunMeta } from "./aggregate.js";
import { deepMerge, type Plan } from "./apply.js";
import { hookScriptPath, renderSettingsPatch, settingsPath } from "./enforce/claude-code.js";
import { missingTemplates, renderTemplate, type TemplateVars } from "./templates.js";
import type { Bank, RunState } from "./types.js";

export interface MaterializeResult {
  written: string[];
  skippedMissingTemplates: string[];
}

export async function materialize(dir: string, bank: Bank, run: RunState, plan: Plan, meta: RunMeta): Promise<MaterializeResult> {
  const vars: TemplateVars = { name: meta.name, idea: meta.idea };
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
  for (const h of plan.hooks) {
    if (missing.has(h.script)) continue;
    await write(hookScriptPath(h.script), await renderTemplate(h.script, vars), true);
  }
  // Claude Code settings are JSON, so hooks and denials merge like any other config fragment.
  const jsonMerges = new Map(plan.jsonMerges);
  const settingsPatch = renderSettingsPatch(plan.hooks.filter((h) => !missing.has(h.script)), plan.denies.map((d) => d.rule));
  if (plan.hooks.length || plan.denies.length) jsonMerges.set(settingsPath, [...(jsonMerges.get(settingsPath) ?? []), settingsPatch]);

  // 2. JSON merges (config fragments the base created, and .claude/settings.json).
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
  const scripts = { ...((pkg.scripts as Record<string, string>) ?? {}), ...Object.fromEntries(plan.scripts), ...checkScripts(plan) };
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
  await write(".prettierignore", ["node_modules", ".next", "out", "build", "dist", "drizzle", "storybook-static", "test-results", "playwright-report", "next-env.d.ts", "package-lock.json", ".claude", "public/openapi.json", ""].join("\n"));
  if (plan.checks.has("secrets")) await write(".secretlintignore", ["node_modules", ".next", ".env.example", "package-lock.json", "drizzle", ""].join("\n"));

  // 4. Aggregates. CLAUDE.md carries the rules; AGENTS.md points at it and keeps create-next-app's
  //    own framework notes below the pointer (CLAUDE.md imports it with @AGENTS.md).
  let scaffoldAgents = "";
  try {
    scaffoldAgents = await readFile(join(dir, "AGENTS.md"), "utf8");
  } catch {
    /* none */
  }
  await write("CLAUDE.md", renderClaudeMd(plan));
  await write("AGENTS.md", renderAgentsMd() + (scaffoldAgents.trim() ? `\n## Framework notes (from create-next-app)\n\n${scaffoldAgents.trim().replace(/^# .*\n/, "")}\n` : ""));
  await write("DECISIONS.md", renderDecisionsMd(bank, run, plan, meta) + renderMissingSection(missing));
  await write("decisions.json", renderDecisionsJson(bank, run, meta));
  await write(".env.example", renderEnvExample(plan));
  await write("lib/env.ts", renderEnvTs(plan));
  if (plan.files.has(".github/workflows/ci.yml") || run.decisions.get("do.ci")?.value === "github-actions") {
    await write(".github/workflows/ci.yml", renderCiWorkflow(plan, { postgres: run.decisions.get("pe.database")?.value === "postgres" }));
  }
  if (run.decisions.get("do.precommit")?.value === "husky") await write(".lintstagedrc.json", renderLintStaged(plan));

  return { written, skippedMissingTemplates: [...missing].sort() };
}

/** Versions where "latest" is known to break on a fresh scaffold today. Review periodically. */
const PINNED: Record<string, string> = {
  vitest: "^3",
  "@vitest/coverage-v8": "^3",
};

function renderMissingSection(missing: Set<string>): string {
  if (!missing.size) return "";
  return ["## Not yet generated", "", "These templates are not part of this version of create-claude-app yet. The decisions above still hold; create the files by hand or wait for an update.", "", ...[...missing].sort().map((m) => `- \`${m}\``), ""].join("\n");
}

function sortKeys<T extends Record<string, unknown>>(o: T): T {
  return Object.fromEntries(Object.entries(o).sort(([a], [b]) => a.localeCompare(b))) as T;
}
