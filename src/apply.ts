// Engine: turns a finished run into a Plan, everything the run will write, deduplicated and with
// conflicts recorded, nothing touched on disk. materialize.ts writes it; aggregate.ts renders from it.

// Modules
import { ALL_CAPABILITIES, type Capabilities } from "./adapters/types.js";
import type { Action, Bank, Check, EnvVar, HookEvent, RunState } from "./types.js";

// Plan types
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
  /** Two decisions used one check name for different commands. The first stays. */
  checkConflicts: { name: string; kept: string; rejected: string; owner: string }[];
  /** domain title -> rules, in insertion order */
  rules: Map<string, string[]>;
  checks: Map<string, Check>;
  env: Map<string, EnvVar>;
  /** question id or domain -> notes */
  notes: Map<string, string[]>;
  /** Hooks the agent will run. What its capability row rules out is under `unenforced` instead. */
  hooks: PlannedHook[];
  /** Static permission denials for the agent's settings file; same rule. */
  denies: PlannedDeny[];
  /** The blocked tier the agent cannot enforce: degraded to gate plus a rule, and recorded in DECISIONS.md. */
  unenforced: { hooks: PlannedHook[]; denies: PlannedDeny[] };
  scaffold: { command: string; why: string }[];
}

// Building the plan
export function emptyPlan(): Plan {
  return {
    files: new Map(),
    fileConflicts: [],
    jsonMerges: new Map(),
    dependencies: new Map(),
    scripts: new Map(),
    scriptConflicts: [],
    checkConflicts: [],
    rules: new Map(),
    checks: new Map(),
    env: new Map(),
    notes: new Map(),
    hooks: [],
    denies: [],
    unenforced: { hooks: [], denies: [] },
    scaffold: [],
  };
}

/** One chosen option's `suppress`: what it vetoes in every other option's actions. */
interface Suppression {
  owner: string;
  why: string;
  checks?: RegExp;
  files?: RegExp;
  packages?: RegExp;
}

/**
 * The plan for a finished run: base files first, then every chosen option's actions in bank order,
 * then the degradation for the agent's capability row (the full row when none is given).
 */
export function buildPlan(bank: Bank, run: RunState, capabilities: Capabilities = ALL_CAPABILITIES): Plan {
  const plan = emptyPlan();
  const ctx: PlanContext = { plan, suppressions: collectSuppressions(bank, run) };
  const titles = new Map<string, string>();
  for (const domain of bank.domains) {
    const title = domain.title;
    for (const s of domain.scaffold ?? []) plan.scaffold.push(s);
    for (const d of domain.dependencies ?? []) for (const p of d.packages) addDependency(ctx, p, d.dev ?? false, `${domain.domain} (base)`);
    for (const f of domain.files ?? []) applyAction(ctx, f, `${domain.domain} (base)`, title, true);
    for (const h of domain.hooks ?? []) applyAction(ctx, h, `${domain.domain} (always-on)`, title, false);
    for (const d of domain.denies ?? []) applyAction(ctx, d, `${domain.domain} (always-on)`, title, false);
    for (const c of domain.checks ?? []) addCheck(ctx, c, `${domain.domain} (always-on)`);
    for (const e of domain.env ?? []) plan.env.set(e.name, e);
    for (const r of domain.rules ?? []) addRule(plan, title, r);

    for (const question of domain.questions) {
      const option = chosenOption(bank, run, question.id);
      if (!option) continue;
      const owner = `${question.id}=${option.value}`;
      titles.set(owner, title);
      for (const action of option.actions) applyAction(ctx, action, owner, title, false);
    }
    titles.set(`${domain.domain} (always-on)`, title);
  }
  degrade(plan, capabilities, titles);
  return plan;
}

// Degradation: the blocked tier on an agent that cannot enforce it
/** Whether the agent's row runs a hook of this event. */
function canRun(caps: Capabilities, event: HookEvent): boolean {
  if (event === "PreToolUse" || event === "PostToolUse") return caps.blockToolCall;
  if (event === "Stop") return caps.stopHook;
  return caps.blockToolCall || caps.stopHook;
}

/**
 * Blocked becomes gate plus a rule: a hook or denial the agent cannot run moves to `unenforced`,
 * its domain gets a rule saying the agent holds it by review and the checks, and its owner gets the
 * note DECISIONS.md prints. Decided once here, never by hand-editing the bank per agent
 * (docs/roadmap-core.md).
 */
function degrade(plan: Plan, caps: Capabilities, titles: Map<string, string>): void {
  const keptHooks: PlannedHook[] = [];
  for (const h of plan.hooks) {
    if (canRun(caps, h.event)) {
      keptHooks.push(h);
      continue;
    }
    plan.unenforced.hooks.push(h);
    const what = h.event === "Stop" ? "cannot run a hook when it stops" : "cannot refuse a tool call before it runs";
    addRule(plan, titles.get(h.owner) ?? "Enforcement", `Not enforced by this agent, which ${what}: \`${h.script}\` (${h.owner}) is held as a rule by review and by \`npm run check\`.`);
    addNote(plan, h.owner, `Marked blocked, but this agent ${what}; \`${h.script}\` is held as gate here.`);
  }
  plan.hooks = keptHooks;
  const keptDenies: PlannedDeny[] = [];
  for (const d of plan.denies) {
    if (caps.denyPermission) {
      keptDenies.push(d);
      continue;
    }
    plan.unenforced.denies.push(d);
    addRule(plan, titles.get(d.owner) ?? "Enforcement", `Not enforced by this agent, which cannot deny a permission statically: \`${d.rule}\` (${d.owner}) is held as a rule by review.`);
    addNote(plan, d.owner, `Marked blocked, but this agent cannot deny a permission statically; \`${d.rule}\` is held as gate here.`);
  }
  plan.denies = keptDenies;
}

function addNote(plan: Plan, owner: string, text: string) {
  const list = plan.notes.get(owner) ?? [];
  list.push(text);
  plan.notes.set(owner, list);
}

interface PlanContext {
  plan: Plan;
  suppressions: Suppression[];
}

/** The option a decision chose, or undefined when the question is not applicable. */
function chosenOption(bank: Bank, run: RunState, id: string) {
  const decision = run.decisions.get(id);
  if (!decision || decision.status === "not-applicable") return undefined;
  return bank.questions.get(id)?.question.options.find((o) => o.value === decision.value);
}

// Suppression: one answer vetoing what others add
/** Every chosen option's `suppress`, gathered before any action runs: a later domain may veto an earlier one. */
function collectSuppressions(bank: Bank, run: RunState): Suppression[] {
  const out: Suppression[] = [];
  for (const [id] of bank.questions) {
    const option = chosenOption(bank, run, id);
    if (!option?.suppress) continue;
    const { checks, files, packages, why } = option.suppress;
    out.push({ owner: `${id}=${option.value}`, why, checks: checks ? new RegExp(checks) : undefined, files: files ? new RegExp(files) : undefined, packages: packages ? new RegExp(packages) : undefined });
  }
  return out;
}

/** Whether a suppression vetoes this value. Records the note on the owner that wanted it. */
function isSuppressed(ctx: PlanContext, kind: "checks" | "files" | "packages", value: string, owner: string, what: string): boolean {
  const s = ctx.suppressions.find((x) => x[kind]?.test(value));
  if (!s) return false;
  if (s.owner !== owner) {
    const list = ctx.plan.notes.get(owner) ?? [];
    list.push(`${what} not generated: ${s.why} (${s.owner}).`);
    ctx.plan.notes.set(owner, list);
  }
  return true;
}

// Collecting actions
function addDependency(ctx: PlanContext, pkg: string, dev: boolean, owner: string) {
  if (isSuppressed(ctx, "packages", pkg, owner, `dependency \`${pkg}\``)) return;
  const { plan } = ctx;
  const existing = plan.dependencies.get(pkg);
  // A runtime dependency wins over a dev one.
  plan.dependencies.set(pkg, { dev: existing ? existing.dev && dev : dev });
}

function addCheck(ctx: PlanContext, check: Check, owner: string) {
  if (isSuppressed(ctx, "checks", check.command, owner, `check \`${check.name}\` (\`${check.command}\`)`)) return;
  const { plan } = ctx;
  const existing = plan.checks.get(check.name);
  if (existing && existing.command !== check.command) {
    plan.checkConflicts.push({ name: check.name, kept: existing.command, rejected: check.command, owner });
    return;
  }
  plan.checks.set(check.name, check);
}

function addRule(plan: Plan, title: string, text: string) {
  const list = plan.rules.get(title) ?? [];
  if (!list.includes(text)) list.push(text);
  plan.rules.set(title, list);
}

/** One action of one owner into the plan. The base may overwrite a file; options may not, and the conflict is recorded. */
function applyAction(ctx: PlanContext, action: Action, owner: string, domainTitle: string, mayOverwrite: boolean) {
  const { plan } = ctx;
  switch (action.type) {
    case "write_file": {
      if (isSuppressed(ctx, "files", action.path, owner, `file \`${action.path}\``)) return;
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
      for (const p of action.packages) addDependency(ctx, p, action.dev ?? false, owner);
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
      addCheck(ctx, { name: action.name, command: action.command, stage: action.stage, slow: action.slow }, owner);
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

// Merging JSON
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
