// Option matrix: node examples/matrix.mjs [--base defaults|recommended|both] [--only q.id,q.id]
//   [--named | --no-named] [--check] [--out dir] [--jobs n]
// One generated tree per option that differs from the base (all defaults, all recommended), plus
// the named combinations below. Every tree is verified offline: the answer was recorded (or the
// base gated it out), the enforcement matches the decisions both ways (expect.mjs), and the
// invariants hold (no missing template, every check reachable from `npm run check`, no unfilled
// placeholder, every hook script present and executable). With --check, each tree is composed on
// one cached create-next-app scaffold, shares one node_modules holding the union of every tree's
// dependencies, and runs each of its fast checks for real. Writes report.md and report.json.
import { spawn } from "node:child_process";
import { cp, mkdir, readdir, readFile, rm, stat, symlink, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { createHash } from "node:crypto";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { loadBank, root } from "../scripts/lib.mjs";
import { expectTree } from "./expect.mjs";

/** An apostrophe on purpose: it reached the starter page's JSX raw once (examples/README.md, F17). */
const IDEA = "a team's shared workspace for tracking small projects";

/** Combinations the one-at-a-time matrix cannot reach: options that only meet each other. */
export const NAMED = [
  { name: "sqlite-paid", answers: { "pe.database": "sqlite", "pm.pricing": "seat", "pm.trial": "time-trial" } },
  { name: "tokens-headless-brand", answers: { "ds.tokens": "tokens-file", "ds.components": "headless", "ds.theming": "brand", "ds.storybook": "storybook" } },
  { name: "docker-websocket-sentry", answers: { "do.hosting": "docker", "pe.realtime": "websocket", "do.observability": "sentry", "do.previews": "per-pr" } },
  { name: "i18n-admin-gdpr", answers: { "pe.i18n": "multi", "ad.admin-ui": "builtin", "pm.privacy": "gdpr", "ad.moderation": "queue" } },
  { name: "openapi-magic-waitlist", answers: { "pe.api": "rest-openapi", "pe.auth": "magic-link", "pm.signup": "waitlist", "ad.roles": "permissions" } },
  { name: "team-shared-exports", answers: { "pm.audience": "team", "ad.exports": "csv", "ad.admin-ui": "builtin", "ad.impersonation": "audited", "do.ci": "none", "do.precommit": "husky" } },
  {
    name: "sqlite-everything",
    answers: { "pe.database": "sqlite", "pe.auth": "email-password", "pm.signup": "invite", "ad.roles": "permissions", "ad.audit": "log", "ad.admin-ui": "builtin", "ad.impersonation": "audited", "ad.exports": "csv", "ad.moderation": "queue", "ad.deletion": "soft", "pm.flags": "db-flags", "pm.privacy": "gdpr", "pe.realtime": "sse", "pe.api": "rest-openapi", "do.observability": "structured-logs" },
  },
];

const TEXT = new Set(["ts", "tsx", "js", "mjs", "cjs", "json", "md", "mdx", "yml", "yaml", "css", "sh", "txt", "html", "example", "env"]);

// ---------------------------------------------------------------------------------------------
// Which trees to build

export function combinations(bank, { bases = ["defaults", "recommended"], only, named = false } = {}) {
  const questions = bank.flatMap((f) => f.data.questions ?? []);
  const out = [];
  for (const base of bases) {
    for (const q of questions) {
      if (only && !only.includes(q.id)) continue;
      const baseValue = base === "defaults" ? q.default : (q.options.find((o) => o.recommended)?.value ?? q.default);
      for (const o of q.options) {
        if (o.value === baseValue) continue;
        out.push({ name: `${base}-${q.id.replace(".", "-")}-${o.value}`, base, answers: { [q.id]: o.value } });
      }
    }
  }
  if (named) for (const n of NAMED) out.push({ name: `named-${n.name}`, base: "defaults", answers: { ...n.answers } });
  return out;
}

// ---------------------------------------------------------------------------------------------
// Verifying one tree

/** Structural checks that hold for every generated tree, whatever the answers. */
export async function invariants(tree) {
  const problems = [];
  const decisions = await readFile(join(tree, "DECISIONS.md"), "utf8").catch(() => "");
  if (decisions.includes("## Not yet generated")) problems.push("DECISIONS.md has a Not yet generated section: a chosen option names a template that does not exist");

  const pkg = JSON.parse(await readFile(join(tree, "package.json"), "utf8").catch(() => "{}"));
  const scripts = pkg.scripts ?? {};
  const reachable = new Set();
  const visit = (name) => {
    if (reachable.has(name) || typeof scripts[name] !== "string") return;
    reachable.add(name);
    for (const m of scripts[name].matchAll(/npm run ([a-z0-9:_-]+)/g)) visit(m[1]);
  };
  visit("check");
  for (const name of Object.keys(scripts).filter((s) => s.startsWith("check:"))) if (!reachable.has(name)) problems.push(`\`${name}\` is not reachable from \`npm run check\``);

  for (const file of await walk(tree)) {
    const ext = file.split(".").pop();
    if (!TEXT.has(ext)) continue;
    const text = await readFile(join(tree, file), "utf8");
    const leak = text.match(/\{\{[a-z_]+\}\}/);
    if (leak) problems.push(`\`${file}\` has an unfilled placeholder ${leak[0]}`);
  }

  const settingsPath = join(tree, ".claude/settings.json");
  if (existsSync(settingsPath)) {
    let settings;
    try {
      settings = JSON.parse(await readFile(settingsPath, "utf8"));
    } catch (e) {
      problems.push(`.claude/settings.json does not parse: ${e.message}`);
    }
    for (const group of Object.values(settings?.hooks ?? {}).flat()) {
      for (const h of group.hooks ?? []) {
        const script = h.command.match(/\.claude\/hooks\/([^/\s"']+\.sh)/)?.[1];
        if (!script) continue;
        const path = join(tree, ".claude/hooks", script);
        const info = await stat(path).catch(() => null);
        if (!info) problems.push(`hook script ${script} missing although .claude/settings.json runs it`);
        else if (!(info.mode & 0o111)) problems.push(`hook script ${script} is not executable`);
      }
    }
  }
  return problems;
}

async function walk(dir, prefix = "") {
  const out = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name === ".git" || entry.name === ".next") continue;
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isSymbolicLink()) continue;
    if (entry.isDirectory()) out.push(...(await walk(join(dir, entry.name), rel)));
    else out.push(rel);
  }
  return out;
}

/** The answers given are the decisions recorded, unless the base gated the question out. */
async function fidelity(tree, answers) {
  const dec = JSON.parse(await readFile(join(tree, "decisions.json"), "utf8"));
  const got = new Map(dec.decisions.map((d) => [d.id, d]));
  const problems = [];
  const notApplicable = [];
  for (const [id, value] of Object.entries(answers)) {
    const d = got.get(id);
    if (!d) problems.push(`${id}: answered ${value} but absent from decisions.json`);
    else if (d.status === "not-applicable") notApplicable.push(`${id}=${value}`);
    else if (d.value !== value) problems.push(`${id}: answered ${value}, recorded ${d.value} (${d.status})`);
    else if (d.status !== "answered") problems.push(`${id}: answered ${value}, recorded as ${d.status}`);
  }
  return { ok: problems.length === 0, notApplicable, ...(problems.length ? { problems } : {}) };
}

// ---------------------------------------------------------------------------------------------
// Generating

async function generate(combo, parentDir, answersDir) {
  const file = join(answersDir, `${combo.name}.json`);
  await writeFile(file, JSON.stringify({ name: combo.name, idea: IDEA, decisions: Object.entries(combo.answers).map(([id, value]) => ({ id, value, status: "answered" })) }, null, 2) + "\n");
  const args = ["tsx", "src/cli.ts", combo.name, IDEA, "--answers", file, "--depth", "thorough", "--offline", "--no-scaffold", "--no-install", "--dir", parentDir];
  if (combo.base === "recommended") args.push("--yes");
  const r = await run("npx", args, root);
  return r.code === 0 ? { ok: true } : { ok: false, error: r.output.slice(-1500) };
}

function run(cmd, args, cwd, { shell = false } = {}) {
  return new Promise((done) => {
    const child = spawn(cmd, args, { cwd, shell, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, CI: "1", NEXT_TELEMETRY_DISABLED: "1", FORCE_COLOR: "0" } });
    let output = "";
    child.stdout.on("data", (d) => (output += d));
    child.stderr.on("data", (d) => (output += d));
    child.on("error", (e) => done({ code: 1, output: output + String(e) }));
    child.on("close", (code) => done({ code: code ?? 1, output }));
  });
}

async function pool(items, jobs, fn) {
  const results = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.max(1, Math.min(jobs, items.length)) }, async () => {
      while (next < items.length) {
        const i = next++;
        results[i] = await fn(items[i], i);
      }
    }),
  );
  return results;
}

// ---------------------------------------------------------------------------------------------
// --check: one scaffold, one node_modules, every tree's fast checks for real

async function ensureBaseScaffold(bank, cacheDir, log) {
  const baseDir = join(cacheDir, "base");
  if (existsSync(join(baseDir, "package.json"))) return baseDir;
  const step = bank.find((f) => f.file === "base.yaml")?.data.scaffold?.[0]?.command;
  if (!step) throw new Error("base.yaml has no scaffold command");
  log(`$ ${step.replace(/\{\{name\}\}/g, "base")}  (once, into ${cacheDir})`);
  await mkdir(cacheDir, { recursive: true });
  const r = await run(step.replace(/\{\{name\}\}/g, "base"), [], cacheDir, { shell: true });
  if (r.code !== 0) throw new Error(`create-next-app failed:\n${r.output.slice(-2000)}`);
  return baseDir;
}

/**
 * Lay the cached scaffold under a generated tree: the CLI refuses an existing directory, so the
 * tree is generated empty and the scaffold's files are added where the engine wrote none. The
 * engine's files win, as they do when the CLI writes onto create-next-app's output, and
 * package.json merges the way materialize merges it: the scaffold's scripts and versions first,
 * the engine's scripts over them, its dependencies only where the scaffold has none, and
 * @types/node lifted to ^22. The scaffold's node_modules, lockfile, git state and notes stay out.
 */
export async function composeOnBase(baseDir, tree) {
  // .next stays: create-next-app leaves its route type declarations there (LayoutProps, PageProps),
  // and tsconfig.json includes them.
  const skip = new Set(["node_modules", "package-lock.json", ".git", "package.json", "AGENTS.md"]);
  for (const entry of await readdir(baseDir, { withFileTypes: true })) {
    if (skip.has(entry.name) || entry.name.startsWith(".union")) continue;
    await cp(join(baseDir, entry.name), join(tree, entry.name), { recursive: true, force: false, errorOnExist: false });
  }
  const base = JSON.parse(await readFile(join(baseDir, "package.json"), "utf8"));
  const own = JSON.parse(await readFile(join(tree, "package.json"), "utf8"));
  const deps = { ...base.dependencies };
  const devDeps = { ...base.devDependencies };
  for (const [k, v] of Object.entries(own.dependencies ?? {})) if (!deps[k] && !devDeps[k]) deps[k] = v;
  for (const [k, v] of Object.entries(own.devDependencies ?? {})) if (!deps[k] && !devDeps[k]) devDeps[k] = v;
  if (devDeps["@types/node"]) devDeps["@types/node"] = "^22";
  await writeFile(join(tree, "package.json"), JSON.stringify({ ...base, name: own.name, private: true, scripts: { ...base.scripts, ...own.scripts }, dependencies: sort(deps), devDependencies: sort(devDeps) }, null, 2) + "\n");
}

/** One node_modules for every tree: the union of their dependencies, installed once beside the scaffold. */
async function installUnion(trees, cacheDir, log) {
  const unionDir = join(cacheDir, "union");
  const deps = {};
  const devDeps = {};
  for (const tree of trees) {
    const p = JSON.parse(await readFile(join(tree, "package.json"), "utf8"));
    for (const [k, v] of Object.entries(p.dependencies ?? {})) if (!deps[k] && !devDeps[k]) deps[k] = v;
    for (const [k, v] of Object.entries(p.devDependencies ?? {})) if (!deps[k] && !devDeps[k]) devDeps[k] = v;
  }
  const count = Object.keys(deps).length + Object.keys(devDeps).length;
  const pkg = { name: "matrix-union", private: true, dependencies: sort(deps), devDependencies: sort(devDeps) };
  const hash = createHash("sha1").update(JSON.stringify(pkg)).digest("hex");
  const marker = join(unionDir, ".installed");
  if (existsSync(marker) && (await readFile(marker, "utf8")) === hash && existsSync(join(unionDir, "node_modules"))) return { unionDir, installed: false, count };
  await mkdir(unionDir, { recursive: true });
  await writeFile(join(unionDir, "package.json"), JSON.stringify(pkg, null, 2) + "\n");
  log(`$ npm install  (${count} packages, the union of every tree, once, into ${unionDir})`);
  const r = await run("npm", ["install", "--no-audit", "--no-fund"], unionDir);
  if (r.code !== 0) throw new Error(`npm install of the union failed:\n${r.output.slice(-3000)}`);
  await writeFile(marker, hash);
  return { unionDir, installed: true, count };
}

const sort = (o) => Object.fromEntries(Object.entries(o).sort(([a], [b]) => a.localeCompare(b)));

async function runChecks(tree, unionDir) {
  await symlink(join(unionDir, "node_modules"), join(tree, "node_modules"), "dir").catch(() => {});
  await run("npx", ["prettier", "--write", ".", "--log-level", "warn"], tree);
  await run("sh", ["-c", "git init -q && git add -A && git -c user.email=matrix@example.com -c user.name=matrix commit -qm scaffold"], tree);
  const scripts = JSON.parse(await readFile(join(tree, "package.json"), "utf8")).scripts ?? {};
  const list = scripts["check:fast"] ?? scripts.check ?? "";
  const names = [...list.matchAll(/npm run (check:[a-z0-9-]+)/g)].map((m) => m[1]);
  const results = [];
  for (const name of names) {
    const r = await run("npm", ["run", name], tree);
    results.push(r.code === 0 ? { name, ok: true } : { name, ok: false, output: r.output.slice(-1200) });
  }
  return results;
}

// ---------------------------------------------------------------------------------------------
// The run and its report

export async function runMatrix({ bases = ["defaults", "recommended"], only, named, out, jobs, check = false, log = () => {} } = {}) {
  const bank = loadBank();
  const combos = combinations(bank, { bases, only, named: named ?? !only });
  out = resolve(out ?? join(tmpdir(), `cca-matrix-${new Date().toISOString().slice(0, 10)}`));
  const answersDir = join(out, "answers");
  const treesDir = join(out, "trees");
  await mkdir(answersDir, { recursive: true });
  await mkdir(treesDir, { recursive: true });
  jobs ??= check ? 3 : 4;
  log(`${combos.length} combinations into ${out}${check ? " (with --check)" : ""}`);

  const baseDir = check ? await ensureBaseScaffold(bank, join(out, ".cache"), log) : null;

  const rows = await pool(combos, jobs, async (combo) => {
    const tree = join(treesDir, combo.name);
    await rm(tree, { recursive: true, force: true });
    const gen = await generate(combo, treesDir, answersDir);
    const row = { ...combo, generated: gen.ok, fidelity: { ok: false, notApplicable: [] }, enforcement: { summary: "", problems: [] }, invariants: [] };
    if (!gen.ok) {
      row.error = gen.error;
      log(`✗ ${combo.name}: the CLI failed`);
      return row;
    }
    row.fidelity = await fidelity(tree, combo.answers);
    try {
      row.enforcement = expectTree(join(tree, "decisions.json"), tree);
    } catch (e) {
      row.enforcement = { summary: "", problems: [`expect.mjs threw: ${e.message}`] };
    }
    row.invariants = await invariants(tree);
    if (baseDir) await composeOnBase(baseDir, tree);
    const n = (row.fidelity.problems?.length ?? 0) + row.enforcement.problems.length + row.invariants.length;
    log(`${rowOk(row) ? "✓" : "✗"} ${combo.name}${row.fidelity.notApplicable.length ? ` (n/a: ${row.fidelity.notApplicable.join(", ")})` : ""}${n ? ` ${n} problem(s)` : ""}`);
    return row;
  });

  if (baseDir) {
    const generated = rows.filter((r) => r.generated).map((r) => join(treesDir, r.name));
    const union = await installUnion(generated, join(out, ".cache"), log);
    log(union.installed ? `installed ${union.count} packages` : `node_modules already holds the union (${union.count} packages)`);
    await pool(rows.filter((r) => r.generated), jobs, async (row) => {
      row.checks = await runChecks(join(treesDir, row.name), union.unionDir);
      const failed = row.checks.filter((c) => !c.ok).map((c) => c.name);
      log(`${failed.length ? "✗" : "✓"} ${row.name}: ${row.checks.length - failed.length}/${row.checks.length} checks${failed.length ? `, failing ${failed.join(", ")}` : ""}`);
    });
  }

  const ok = rows.every(rowOk);
  const reportPath = join(out, "report.md");
  await writeFile(reportPath, renderReport(rows, { out, check }));
  await writeFile(join(out, "report.json"), JSON.stringify({ out, check, ok, rows }, null, 2) + "\n");
  return { ok, rows, reportPath };
}

function rowOk(row) {
  return row.generated && row.fidelity.ok && row.enforcement.problems.length === 0 && row.invariants.length === 0 && (row.checks ?? []).every((c) => c.ok);
}

function renderReport(rows, { out, check }) {
  const pass = rows.filter(rowOk).length;
  const lines = [`# Option matrix`, ``, `${pass} of ${rows.length} trees pass. Generated into \`${out}\` on ${new Date().toISOString().slice(0, 10)}${check ? ", fast checks run on each tree with a shared node_modules" : ", generation only (no scaffold, no install)"}.`, ``];
  lines.push(`| Tree | Base | Answers | Result |`, `| --- | --- | --- | --- |`);
  for (const r of rows) {
    const answers = Object.entries(r.answers).map(([k, v]) => `${k}=${v}`).join(", ");
    const parts = [];
    if (!r.generated) parts.push("CLI failed");
    if (r.fidelity.notApplicable.length) parts.push(`n/a under this base: ${r.fidelity.notApplicable.join(", ")}`);
    if (r.fidelity.problems?.length) parts.push(`fidelity: ${r.fidelity.problems.length}`);
    if (r.enforcement.problems.length) parts.push(`enforcement: ${r.enforcement.problems.length}`);
    if (r.invariants.length) parts.push(`invariants: ${r.invariants.length}`);
    if (r.checks) {
      const failed = r.checks.filter((c) => !c.ok);
      parts.push(failed.length ? `checks ${r.checks.length - failed.length}/${r.checks.length}, failing ${failed.map((c) => `\`${c.name}\``).join(", ")}` : `checks ${r.checks.length}/${r.checks.length}`);
    }
    lines.push(`| \`${r.name}\` | ${r.base} | ${answers} | ${rowOk(r) ? "pass" : "**fail**"}${parts.length ? ": " + parts.join("; ") : ""} |`);
  }
  const failing = rows.filter((r) => !rowOk(r));
  if (failing.length) {
    lines.push(``, `## Problems`, ``);
    for (const r of failing) {
      lines.push(`### \`${r.name}\``, ``);
      if (r.error) lines.push("```", r.error.trim(), "```", "");
      for (const p of [...(r.fidelity.problems ?? []), ...r.enforcement.problems, ...r.invariants]) lines.push(`- ${p}`);
      for (const c of (r.checks ?? []).filter((c) => !c.ok)) lines.push(``, `\`${c.name}\`:`, ``, "```", (c.output ?? "").trim(), "```");
      lines.push(``);
    }
  }
  return lines.join("\n") + "\n";
}

// ---------------------------------------------------------------------------------------------
// CLI

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const argv = process.argv.slice(2);
  const flag = (name) => {
    const i = argv.indexOf(`--${name}`);
    return i >= 0 ? argv[i + 1] : undefined;
  };
  const has = (name) => argv.includes(`--${name}`);
  const base = flag("base") ?? "both";
  const bases = base === "both" ? ["defaults", "recommended"] : [base];
  const only = flag("only")?.split(",");
  const result = await runMatrix({ bases, only, named: has("no-named") ? false : has("named") ? true : undefined, out: flag("out"), jobs: flag("jobs") ? Number(flag("jobs")) : undefined, check: has("check"), log: (line) => console.log(line) });
  const pass = result.rows.filter(rowOk).length;
  console.log(`\n${pass} of ${result.rows.length} trees pass. Report: ${result.reportPath}`);
  process.exit(result.ok ? 0 : 1);
}
