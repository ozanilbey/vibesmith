// Example tool: enforcement fidelity. node examples/expect.mjs <name> <generated-tree>
// From the YAML alone, for every decision in decisions.json, list the rules, checks, hooks,
// denials and files each chosen option adds, then look for each in the generated project.
// Independent of src/apply.ts on purpose. examples/matrix.mjs imports expectTree() and runs it
// on every tree of the option matrix.

// Modules
import { readFileSync, existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { fillWords, loadBank } from "../scripts/lib.mjs";

const bank = loadBank();

// Comparing a tree with its decisions
/** Compare a generated tree with the decisions that produced it. Returns a summary line and the problems. */
export function expectTree(decisionsPath, tree) {
const dec = JSON.parse(readFileSync(decisionsPath, "utf8"));
const claude = readFileSync(join(tree, "CLAUDE.md"), "utf8");
const settings = JSON.parse(readFileSync(join(tree, ".claude/settings.json"), "utf8"));
const pkg = JSON.parse(readFileSync(join(tree, "package.json"), "utf8"));
const hookCmds = Object.values(settings.hooks ?? {}).flat().flatMap((g) => g.hooks.map((h) => h.command));
const denies = settings.permissions?.deny ?? [];
const norm = (s) => fillWords(s).replace(/\s+/g, " ").trim();
const problems = [];
let expectedRules = 0, expectedChecks = 0, expectedHooks = 0, expectedDenies = 0, expectedFiles = 0;
function expectActions(owner, actions) {
  for (const raw of actions ?? []) {
    // The bank carries the agent's words as placeholders; the tree was generated for Claude Code.
    const a = { ...raw, ...(raw.text ? { text: fillWords(raw.text) } : {}), ...(raw.path ? { path: fillWords(raw.path) } : {}), ...(raw.rule ? { rule: fillWords(raw.rule) } : {}) };
    if (isSuppressed(a)) { suppressedCount++; if (a.type === "add_check" && pkg.scripts[`check:${a.name}`]) problems.push(`${owner}: check:${a.name} present although suppressed`); if (a.type === "write_file" && existsSync(join(tree, a.path))) problems.push(`${owner}: file ${a.path} written although suppressed`); continue; }
    if (a.type === "add_rule") { expectedRules++; if (!norm(claude).includes(norm(a.text))) problems.push(`${owner}: rule missing in CLAUDE.md: ${a.text.slice(0, 70)}…`); }
    if (a.type === "add_check") { expectedChecks++; if (!pkg.scripts[`check:${a.name}`]) problems.push(`${owner}: check:${a.name} missing in package.json`); }
    if (a.type === "add_hook") { expectedHooks++; if (!hookCmds.some((c) => c.includes(`/${a.script}.sh`))) problems.push(`${owner}: hook ${a.script} missing in settings.json`); if (!existsSync(join(tree, ".claude/hooks", a.script + ".sh"))) problems.push(`${owner}: hook script ${a.script}.sh not written`); }
    if (a.type === "deny_permission") { expectedDenies++; if (!denies.includes(a.rule)) problems.push(`${owner}: deny ${a.rule} missing`); }
    if (a.type === "write_file") { expectedFiles++; if (!existsSync(join(tree, a.path))) problems.push(`${owner}: file ${a.path} not written`); }
  }
}
const chosen = new Map(dec.decisions.map((d) => [d.id, d]));
// A chosen option's `suppress` vetoes matching actions of every other option (docs/schema.md).
const suppressions = [];
for (const { data } of bank) for (const q of data.questions ?? []) { const d = chosen.get(q.id); if (!d || d.status === "not-applicable") continue; const o = q.options.find((o) => o.value === d.value); if (o?.suppress) suppressions.push({ owner: `${q.id}=${o.value}`, checks: o.suppress.checks && new RegExp(o.suppress.checks), files: o.suppress.files && new RegExp(o.suppress.files), packages: o.suppress.packages && new RegExp(o.suppress.packages) }); }
const isSuppressed = (a) => suppressions.some((s) => (a.type === "add_check" && s.checks?.test(a.command)) || (a.type === "write_file" && s.files?.test(a.path)) || (a.type === "add_dependency" && a.packages.some((p) => s.packages?.test(p))));
let suppressedCount = 0;
for (const { data } of bank) {
  if (!data.questions?.length) { expectActions(`${data.domain} always-on`, [...(data.hooks ?? []), ...(data.denies ?? []), ...(data.files ?? [])]); for (const r of data.rules ?? []) { expectedRules++; if (!norm(claude).includes(norm(r))) problems.push(`${data.domain} always-on rule missing: ${r.slice(0, 70)}…`); } continue; }
  for (const q of data.questions) {
    const d = chosen.get(q.id);
    if (!d || d.status === "not-applicable") continue;
    const opt = q.options.find((o) => o.value === d.value);
    expectActions(`${q.id}=${d.value}`, opt.actions);
  }
}
// The other direction: rules in CLAUDE.md that no decision produced, and hooks/denies likewise.
const allRuleTexts = new Set();
for (const { data } of bank) { for (const r of data.rules ?? []) allRuleTexts.add(norm(r)); for (const q of data.questions ?? []) for (const o of q.options) for (const a of o.actions) if (a.type === "add_rule") allRuleTexts.add(norm(a.text)); }
const chosenRuleTexts = new Set();
for (const { data } of bank) { for (const r of data.rules ?? []) chosenRuleTexts.add(norm(r)); for (const q of data.questions ?? []) { const d = chosen.get(q.id); if (!d || d.status === "not-applicable") continue; for (const a of q.options.find((o) => o.value === d.value).actions) if (a.type === "add_rule") chosenRuleTexts.add(norm(a.text)); } }
for (const line of claude.split("\n")) {
  const m = line.match(/^- (.*)$/); if (!m) continue; const t = norm(m[1]);
  if (allRuleTexts.has(t) && !chosenRuleTexts.has(t)) problems.push(`CLAUDE.md carries a rule no decision chose: ${t.slice(0, 70)}…`);
}
const chosenHooks = new Set(); const chosenDenies = new Set();
for (const { data } of bank) { for (const h of data.hooks ?? []) chosenHooks.add(h.script); for (const dn of data.denies ?? []) chosenDenies.add(fillWords(dn.rule)); for (const q of data.questions ?? []) { const d = chosen.get(q.id); if (!d || d.status === "not-applicable") continue; for (const a of q.options.find((o) => o.value === d.value).actions) { if (a.type === "add_hook") chosenHooks.add(a.script); if (a.type === "deny_permission") chosenDenies.add(fillWords(a.rule)); } } }
for (const c of hookCmds) { const s = c.match(/\/([^/]+)\.sh/)?.[1]; if (s && !chosenHooks.has(s)) problems.push(`settings.json hook ${s} not produced by any decision`); }
for (const r of denies) if (!chosenDenies.has(r)) problems.push(`settings.json deny ${r} not produced by any decision`);
const summary = `expected ${expectedRules} rules, ${expectedChecks} checks, ${expectedHooks} hooks, ${expectedDenies} denials, ${expectedFiles} files (${suppressedCount} actions suppressed); found ${hookCmds.length} hook commands, ${denies.length} denials, ${Object.keys(pkg.scripts).filter((k) => k.startsWith("check:")).length} check scripts`;
return { summary, problems };
}

// Execution
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [name, tree] = process.argv.slice(2);
  const { summary, problems } = expectTree(`examples/${name}/decisions.json`, tree);
  console.log(`${name}: ${summary}`);
  if (problems.length) { for (const p of problems) console.log("  ! " + p); process.exit(1); }
  console.log("  enforcement matches the decisions both ways");
}
