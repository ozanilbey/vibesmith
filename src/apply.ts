// Turns finalized decisions into a Plan: everything the run will write, deduplicated and with
// conflicts recorded, but nothing touched on disk yet. materialize.ts writes it.
import type { Action, Bank, Check, EnvVar, HookEvent, RunState } from "./types.js";

export interface PlannedFile {
  path: string;
  template: string;
  owner: string;
}

export interface FileConflict {
  path: string;
  owner: string;
  firstOwner: string;
}

export interface PlannedHook {
  event: HookEvent;
  matcher: string;
  script: string;
  blocks: boolean;
  owner: string;
}

export interface PlannedDeny {
  rule: string;
  owner: string;
}

export interface Plan {
  files: Map<string, PlannedFile>;
  fileConflicts: FileConflict[];
  jsonMerges: Map<string, Record<string, unknown>[]>;
  dependencies: Map<string, { dev: boolean }>;
  scripts: Map<string, string>;
  scriptConflicts: { name: string; kept: string; rejected: string; owner: string }[];
  /** domain title -> rules, in insertion order */
  rules: Map<string, string[]>;
  checks: Map<string, Check>;
  env: Map<string, EnvVar>;
  /** question id or domain -> notes */
  notes: Map<string, string[]>;
  hooks: PlannedHook[];
  /** permissions.deny rules for .claude/settings.json */
  denies: PlannedDeny[];
  scaffold: { command: string; why: string }[];
}

export function emptyPlan(): Plan {
  return {
    files: new Map(),
    fileConflicts: [],
    jsonMerges: new Map(),
    dependencies: new Map(),
    scripts: new Map(),
    scriptConflicts: [],
    rules: new Map(),
    checks: new Map(),
    env: new Map(),
    notes: new Map(),
    hooks: [],
    denies: [],
    scaffold: [],
  };
}

export function buildPlan(bank: Bank, run: RunState): Plan {
  const plan = emptyPlan();
  for (const domain of bank.domains) {
    const title = domain.title;
    for (const s of domain.scaffold ?? []) plan.scaffold.push(s);
    for (const d of domain.dependencies ?? []) for (const p of d.packages) addDependency(plan, p, d.dev ?? false);
    for (const f of domain.files ?? []) applyAction(plan, f, `${domain.domain} (base)`, title, true);
    for (const h of domain.hooks ?? []) applyAction(plan, h, `${domain.domain} (always-on)`, title, false);
    for (const d of domain.denies ?? []) applyAction(plan, d, `${domain.domain} (always-on)`, title, false);
    for (const c of domain.checks ?? []) plan.checks.set(c.name, c);
    for (const e of domain.env ?? []) plan.env.set(e.name, e);
    for (const r of domain.rules ?? []) addRule(plan, title, r);

    for (const question of domain.questions) {
      const decision = run.decisions.get(question.id);
      if (!decision || decision.status === "not-applicable") continue;
      const option = question.options.find((o) => o.value === decision.value);
      if (!option) continue;
      const owner = `${question.id}=${option.value}`;
      for (const action of option.actions) applyAction(plan, action, owner, title, false);
    }
  }
  return plan;
}

function addDependency(plan: Plan, pkg: string, dev: boolean) {
  const existing = plan.dependencies.get(pkg);
  // A runtime dependency wins over a dev one.
  plan.dependencies.set(pkg, { dev: existing ? existing.dev && dev : dev });
}

function addRule(plan: Plan, title: string, text: string) {
  const list = plan.rules.get(title) ?? [];
  if (!list.includes(text)) list.push(text);
  plan.rules.set(title, list);
}

function applyAction(plan: Plan, action: Action, owner: string, domainTitle: string, mayOverwrite: boolean) {
  switch (action.type) {
    case "write_file": {
      const existing = plan.files.get(action.path);
      if (existing && !mayOverwrite) {
        plan.fileConflicts.push({ path: action.path, owner, firstOwner: existing.owner });
        return;
      }
      plan.files.set(action.path, { path: action.path, template: action.template, owner });
      return;
    }
    case "merge_json": {
      const list = plan.jsonMerges.get(action.path) ?? [];
      list.push(action.value);
      plan.jsonMerges.set(action.path, list);
      return;
    }
    case "add_dependency":
      for (const p of action.packages) addDependency(plan, p, action.dev ?? false);
      return;
    case "add_script": {
      const existing = plan.scripts.get(action.name);
      if (existing && existing !== action.command) {
        plan.scriptConflicts.push({ name: action.name, kept: existing, rejected: action.command, owner });
        return;
      }
      plan.scripts.set(action.name, action.command);
      return;
    }
    case "add_rule":
      addRule(plan, domainTitle, action.text);
      return;
    case "add_check":
      plan.checks.set(action.name, { name: action.name, command: action.command, stage: action.stage });
      return;
    case "add_env":
      plan.env.set(action.name, { name: action.name, example: action.example, secret: action.secret });
      return;
    case "record_note": {
      const list = plan.notes.get(owner) ?? [];
      list.push(action.text.trim());
      plan.notes.set(owner, list);
      return;
    }
    case "add_hook":
      if (!plan.hooks.some((h) => h.script === action.script && h.event === action.event)) {
        plan.hooks.push({ event: action.event, matcher: action.matcher, script: action.script, blocks: action.blocks, owner });
      }
      return;
    case "deny_permission":
      if (!plan.denies.some((d) => d.rule === action.rule)) plan.denies.push({ rule: action.rule, owner });
      return;
  }
}

/** Deep merge for merge_json: objects merge, arrays union, scalars overwrite. */
export function deepMerge(base: Record<string, unknown>, patch: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = { ...base };
  for (const [k, v] of Object.entries(patch)) {
    const cur = out[k];
    if (Array.isArray(cur) && Array.isArray(v)) out[k] = [...cur, ...v.filter((x) => !cur.some((y) => JSON.stringify(y) === JSON.stringify(x)))];
    else if (isObject(cur) && isObject(v)) out[k] = deepMerge(cur, v);
    else out[k] = v;
  }
  return out;
}

function isObject(x: unknown): x is Record<string, unknown> {
  return typeof x === "object" && x !== null && !Array.isArray(x);
}
