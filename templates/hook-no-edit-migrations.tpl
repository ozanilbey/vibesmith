#!/bin/sh
# Created by create-claude-app for decision do.migrations=on-deploy. Claude Code PreToolUse hook for Edit|Write.
# Blocks (exit 2, reason on stderr) any Edit of a file under drizzle/, and any Write to a path
# under drizzle/ that already exists. New migration files (from `npm run db:generate`) are fine.
# Why: DECISIONS.md (do.migrations) says migrations run on deploy. A migration that exists in
# the repository may already have been applied somewhere; changing it means two databases with
# the same migration name and different schemas. Fix forward with a new migration.
# Input: the tool call JSON on stdin ({ tool_name, tool_input: { file_path, content, old_string,
# new_string } }). Exit 0 lets the call through.
node -e '
const fs = require("fs");
let raw = "";
process.stdin.on("data", (chunk) => (raw += chunk));
process.stdin.on("end", () => {
  let call = {};
  try { call = JSON.parse(raw || "{}"); } catch { process.exit(0); }
  const input = call.tool_input || {};
  const root = (call.cwd || process.env.CLAUDE_PROJECT_DIR || process.cwd()).replace(/\\/g, "/");
  const file = String(input.file_path || input.path || "").replace(/\\/g, "/");
  const rel = file.startsWith(root + "/") ? file.slice(root.length + 1) : file;
  if (!/^drizzle\//.test(rel)) process.exit(0);
  const isEdit = typeof input.old_string === "string";
  let exists = false;
  try { exists = fs.existsSync(file) || fs.existsSync(root + "/" + rel); } catch {}
  if (isEdit || exists) {
    process.stderr.write("hook-no-edit-migrations: " + rel + " is an applied migration and must not change; generate a new one with npm run db:generate (DECISIONS.md, do.migrations)\n");
    process.exit(2);
  }
  process.exit(0);
});
'
