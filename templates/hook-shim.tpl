#!/usr/bin/env node
// Created by {{generator}}. The hook shim for {{agent}}: translates the agent's hook payload into the
// protocol the scripts in {{hooksDir}} speak (tool_name, tool_input, cwd; exit 2 refuses the call with
// the reason on stderr), runs the named script, and passes its verdict through. The argument `deny`
// enforces the permission rules in {{hooksDir}}/vibesmith-deny.json (the canonical Tool(pattern)
// syntax DECISIONS.md lists) before any tool runs. Usage: node vibesmith-hook.mjs <script>|deny,
// with the agent's JSON payload on stdin. Exit 0 lets the call through.
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, isAbsolute, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const script = process.argv[2] ?? "";

// The payload
let raw = "";
process.stdin.setEncoding("utf8");
for await (const chunk of process.stdin) raw += chunk;
let call = {};
try {
  call = JSON.parse(raw || "{}");
} catch {
  process.exit(0);
}
const root = String(call.cwd ?? call.workspaceRoot ?? call.workspace_root ?? process.env.CLAUDE_PROJECT_DIR ?? process.env.GEMINI_PROJECT_DIR ?? process.env.GROK_WORKSPACE_ROOT ?? findRoot(here));

// Normalising: camelCase to snake_case, array commands to strings, agent tool names to the canonical four
const snake = (k) => k.replace(/[A-Z]/g, (c) => "_" + c.toLowerCase());
const toolName = String(call.tool_name ?? call.toolName ?? "");
let input = call.tool_input ?? call.toolInput ?? {};
if (input && typeof input === "object" && !Array.isArray(input)) input = Object.fromEntries(Object.entries(input).map(([k, v]) => [snake(k), v]));
else input = {};
if (Array.isArray(input.command)) input.command = input.command.map(String).join(" ");
const canonical = (name) => (/patch|edit|replace/i.test(name) ? "Edit" : /write|create/i.test(name) ? "Write" : /shell|bash|command|terminal|exec/i.test(name) ? "Bash" : /read|cat|view/i.test(name) ? "Read" : name);

// One call per touched file: Codex's apply_patch carries several files in one patch text
const calls = [];
const patchText = typeof input.patch === "string" ? input.patch : typeof input.input === "string" && /\*\*\* (Add|Update|Delete) File:/.test(input.input) ? input.input : null;
if (/apply_patch/i.test(toolName) && patchText) {
  let file = null;
  let kind = "Edit";
  let added = [];
  let removed = [];
  const flush = () => {
    if (file) calls.push(kind === "Write" ? { tool_name: "Write", tool_input: { file_path: file, content: added.join("\n") } } : { tool_name: "Edit", tool_input: { file_path: file, old_string: removed.join("\n"), new_string: added.join("\n") } });
    file = null;
    added = [];
    removed = [];
  };
  for (const line of patchText.split("\n")) {
    const header = line.match(/^\*\*\* (Add|Update|Delete) File: (.+)$/);
    if (header) {
      flush();
      file = header[2].trim();
      kind = header[1] === "Add" ? "Write" : "Edit";
      continue;
    }
    const move = line.match(/^\*\*\* Move to: (.+)$/);
    if (move) {
      calls.push({ tool_name: "Write", tool_input: { file_path: move[1].trim(), content: "" } });
      continue;
    }
    if (!file) continue;
    if (line.startsWith("+")) added.push(line.slice(1));
    else if (line.startsWith("-")) removed.push(line.slice(1));
  }
  flush();
} else {
  calls.push({ tool_name: canonical(toolName), tool_input: input });
}

// Deny mode: the canonical permission rules
if (script === "deny") {
  let rules = [];
  try {
    rules = JSON.parse(readFileSync(join(here, "vibesmith-deny.json"), "utf8")).deny ?? [];
  } catch {
    process.exit(0);
  }
  for (const c of calls) {
    for (const rule of rules) {
      if (!denies(rule, c)) continue;
      process.stderr.write(`vibesmith deny: ${rule} refuses this ${c.tool_name} call (DECISIONS.md; change the decision with the revisit-decision skill, never the rule)\n`);
      process.exit(2);
    }
  }
  process.exit(0);
}

// Run mode: the named script, once per call
const target = join(here, `${script}.sh`);
if (!existsSync(target)) process.exit(0);
for (const c of calls) {
  const r = spawnSync(target, { input: JSON.stringify({ ...call, cwd: root, tool_name: c.tool_name, tool_input: c.tool_input }), cwd: root, env: { ...process.env, CLAUDE_PROJECT_DIR: root }, encoding: "utf8" });
  if (r.status === 0) continue;
  process.stderr.write(r.stderr || `${script}: refused\n`);
  process.exit(r.status ?? 1);
}
process.exit(0);

// Helpers
function findRoot(from) {
  let d = from;
  for (let i = 0; i < 8; i++) {
    if (existsSync(join(d, "package.json"))) return d;
    const up = dirname(d);
    if (up === d) break;
    d = up;
  }
  return process.cwd();
}

/** A path glob: ** crosses directories, * stays in one, ? is one character. */
function globToRegExp(glob) {
  let re = "";
  for (let i = 0; i < glob.length; i++) {
    const ch = glob[i];
    if (ch === "*" && glob[i + 1] === "*") {
      re += ".*";
      i++;
      if (glob[i + 1] === "/") i++;
    } else if (ch === "*") re += "[^/]*";
    else if (ch === "?") re += "[^/]";
    else re += ch.replace(/[.+^${}()|[\]\\]/g, "\\$&");
  }
  return new RegExp(`^${re}$`);
}

/** Whether a canonical rule (Read(./.env), Edit(./x/**), Bash(git push --force*)) refuses a call. A Read denial also covers Edit and Write. */
function denies(rule, c) {
  const m = rule.match(/^(\w+)\((.*)\)$/);
  if (!m) return false;
  const [, tool, pattern] = m;
  if (tool === "Bash") {
    if (c.tool_name !== "Bash") return false;
    const cmd = String(c.tool_input.command ?? "").trim();
    const re = new RegExp(`^${pattern.replace(/:\*$/, " *").split("*").map((s) => s.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join(".*").replace(/ \.\*$/, "( .*)?")}$`);
    return re.test(cmd);
  }
  const covers = tool === "Read" ? ["Read", "Edit", "Write"] : [tool];
  if (!covers.includes(c.tool_name)) return false;
  const file = String(c.tool_input.file_path ?? c.tool_input.path ?? "");
  if (!file) return false;
  const rel = (isAbsolute(file) ? relative(root, file) : file).replace(/\\/g, "/").replace(/^\.\//, "");
  return globToRegExp(pattern.replace(/^\.\//, "")).test(rel);
}
