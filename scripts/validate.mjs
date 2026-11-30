// Bank script: validates every questions/*.yaml against schema/domain.schema.json and checks the
// cross-references the schema cannot express (npm run validate). Exit code 1 on any problem.

// Modules
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import Ajv from "ajv/dist/2020.js";
import { root, loadBank, allActions, allQuestions } from "./lib.mjs";

// Setup
const schema = JSON.parse(readFileSync(join(root, "schema/domain.schema.json"), "utf8"));
const ajv = new Ajv({ allErrors: true, strict: true });
const validate = ajv.compile(schema);

const bank = loadBank();
const problems = [];
const problem = (file, msg) => problems.push(`${file}: ${msg}`);

// 1. Schema
for (const { file, data } of bank) {
  if (!validate(data)) {
    for (const e of validate.errors) problem(file, `${e.instancePath || "/"} ${e.message}`);
  }
}

// 2. Unique ids, prefixes match domain, exactly one recommended, default is an option value
const prefixes = { security: "sec", "product-engineering": "pe", devops: "do", "product-management": "pm", administration: "ad", design: "ds" };
const ids = new Map();
const valuesOf = new Map();
for (const { file, data, q } of allQuestions(bank)) {
  if (ids.has(q.id)) problem(file, `duplicate id ${q.id} (also in ${ids.get(q.id)})`);
  ids.set(q.id, file);
  const prefix = prefixes[data.domain];
  if (prefix && !q.id.startsWith(prefix + ".")) problem(file, `${q.id} should start with "${prefix}."`);
  const values = q.options.map((o) => o.value);
  valuesOf.set(q.id, new Set(values));
  if (new Set(values).size !== values.length) problem(file, `${q.id} has duplicate option values`);
  const rec = q.options.filter((o) => o.recommended);
  if (rec.length !== 1) problem(file, `${q.id} must have exactly one recommended option, has ${rec.length}`);
  if (!values.includes(q.default)) problem(file, `${q.id} default "${q.default}" is not an option`);
  for (const o of q.options) {
    if (o.verifier === "blocked" && !o.actions.some((a) => (a.type === "add_hook" && a.blocks) || a.type === "deny_permission")) {
      problem(file, `${q.id}=${o.value} is marked blocked but adds no blocking hook or permission denial`);
    }
    if (o.verifier !== "blocked" && o.actions.some((a) => (a.type === "add_hook" && a.blocks) || a.type === "deny_permission")) {
      problem(file, `${q.id}=${o.value} adds a blocking hook or denial but is not marked blocked`);
    }
    for (const a of o.actions) if (a.type === "add_hook" && !["PreToolUse", "PostToolUse"].includes(a.event) && a.matcher !== "*") problem(file, `${q.id}=${o.value} hook ${a.script}: ${a.event} takes no matcher; use *`);
    for (const [k, v] of Object.entries(o.suppress ?? {})) {
      if (k === "why") continue;
      try { new RegExp(v); } catch { problem(file, `${q.id}=${o.value} suppress.${k} is not a regular expression`); }
    }
    if (o.verifier === "gate" && !o.actions.some((a) => a.type === "add_check")) {
      // A gate option must add a check or rely on one added by another option of the same
      // question that always exists. We require the check inline to keep it honest.
      problem(file, `${q.id}=${o.value} is marked gate but adds no check`);
    }
  }
}
for (const { file, data } of bank) {
  if (data.gate && !data.gate.id.startsWith(prefixes[data.domain] + ".")) problem(file, `gate id ${data.gate.id} has wrong prefix`);
  if (data.scaffold && data.domain !== "base") problem(file, `only base.yaml may use scaffold`);
  for (const h of data.hooks ?? []) if (!["PreToolUse", "PostToolUse"].includes(h.event) && h.matcher !== "*") problem(file, `always-on hook ${h.script}: ${h.event} takes no matcher; use *`);
}

// 3. requires / implies point at real questions and values
const order = [...allQuestions(bank)].map((x) => x.q.id);
for (const { file, q } of allQuestions(bank)) {
  if (q.requires) {
    const target = valuesOf.get(q.requires.question);
    if (!target) problem(file, `${q.id} requires unknown question ${q.requires.question}`);
    else {
      for (const v of q.requires.in) if (!target.has(v)) problem(file, `${q.id} requires ${q.requires.question} in [${v}] which is not an option`);
      // A forward `requires` is allowed: the engine pulls the referenced question forward (docs/flow.md).
    }
  }
  for (const o of q.options) {
    for (const imp of o.implies ?? []) {
      const target = valuesOf.get(imp.question);
      if (!target) problem(file, `${q.id}=${o.value} implies unknown question ${imp.question}`);
      else if (!target.has(imp.value)) problem(file, `${q.id}=${o.value} implies ${imp.question}=${imp.value}, not an option`);
      for (const a of imp.accepts ?? []) { if (target && !target.has(a)) problem(file, `${q.id}=${o.value} implies ${imp.question} accepts "${a}", not an option`); if (a === imp.value) problem(file, `${q.id}=${o.value} implies ${imp.question}: accepts repeats the value`); }
      if (imp.question === q.id) problem(file, `${q.id} implies itself`);
    }
  }
}

// 4. Templates referenced exist in templates/MANIFEST.md (generated by build-docs)
const manifestPath = join(root, "templates/MANIFEST.md");
const manifest = existsSync(manifestPath) ? readFileSync(manifestPath, "utf8") : "";
const manifestKeys = new Set([...manifest.matchAll(/^\| `([a-z0-9-]+)` \|/gm)].map((m) => m[1]));
const templateTargets = new Map();
for (const { file, owner, action } of allActions(bank)) {
  if (action.type === "add_hook") {
    if (manifest && !manifestKeys.has(action.script)) problem(file, `${owner} uses hook template "${action.script}" missing from templates/MANIFEST.md (run npm run build:docs)`);
    continue;
  }
  if (action.type !== "write_file") continue;
  if (manifest && !manifestKeys.has(action.template)) problem(file, `${owner} uses template "${action.template}" missing from templates/MANIFEST.md (run npm run build:docs)`);
  const prev = templateTargets.get(action.template);
  if (prev && prev !== action.path) problem(file, `template "${action.template}" written to both ${prev} and ${action.path}`);
  templateTargets.set(action.template, action.path);
}

// 5. Check names unique per command (same name must mean same command). Always-on domain
// checks count too: `plan.checks` is keyed by name, so a second meaning silently replaces the
// first (examples/README.md, F2).
const checks = new Map();
const everyCheck = function* () {
  for (const { file, data } of bank) for (const c of data.checks ?? []) yield { file, owner: `${data.domain} (always-on checks)`, action: c };
  for (const x of allActions(bank)) if (x.action.type === "add_check") yield x;
};
for (const { file, owner, action } of everyCheck()) {
  const prev = checks.get(action.name);
  if (prev && prev !== action.command) problem(file, `${owner} check "${action.name}" has a different command than an earlier use (${prev})`);
  checks.set(action.name, action.command);
  // A browser, a container build or the network has no place at a turn end: such a check must be
  // marked slow so the Stop hook leaves it to `npm run check` and CI (docs/decisions.md D19).
  if (/\b(playwright|storybook build|docker|npm audit)\b/.test(action.command) && action.slow !== true)
    problem(file, `${owner} check "${action.name}" (${action.command}) needs a browser, a container or the network and is not marked slow: true`);
}

// Report
const questionCount = order.length;
const optionCount = [...allQuestions(bank)].reduce((n, x) => n + x.q.options.length, 0);
const actionCount = [...allActions(bank)].length;
const denyCount = [...allActions(bank)].filter((x) => x.action.type === "deny_permission").length;
const hookCount = [...allActions(bank)].filter((x) => x.action.type === "add_hook").length;

if (problems.length) {
  console.error(problems.join("\n"));
  console.error(`\n${problems.length} problem(s).`);
  process.exit(1);
}
console.log(`ok: ${bank.length} files, ${questionCount} questions, ${optionCount} options, ${actionCount} actions, ${templateTargets.size} templates, ${checks.size} checks, ${hookCount} hooks, ${denyCount} denials`);
