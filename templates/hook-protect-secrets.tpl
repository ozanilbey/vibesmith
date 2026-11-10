#!/bin/sh
# Created by create-claude-app (security). Claude Code PreToolUse hook for Edit|Write|Bash.
# Blocks (exit 2, reason on stderr) any tool call that would:
#   - edit, write, read or print a .env file (.env, .env.local, .env.production...; .env.example
#     is fine because it holds no values), via Edit/Write or a Bash command;
#   - write content containing something that looks like a live credential (sk_live_, AWS access
#     key ids, private key blocks, GitHub or Slack tokens).
# Why: DECISIONS.md (Security) says secrets live only in environment variables validated by
# lib/env.ts, never in code and never in files an agent reads back into its context.
# Input: the tool call JSON on stdin ({ tool_name, tool_input: { file_path | path, content |
# new_string, command } }). Exit 0 lets the call through.
node -e '
let raw = "";
process.stdin.on("data", (chunk) => (raw += chunk));
process.stdin.on("end", () => {
  let call = {};
  try { call = JSON.parse(raw || "{}"); } catch { process.exit(0); }
  const input = call.tool_input || {};
  const path = String(input.file_path || input.path || "");
  const content = String(input.content || input.new_string || "");
  const command = String(input.command || "");
  const envFile = /(^|[\/\s"=:])\.env(\.(?!example\b)[A-Za-z0-9_.-]+)?(?=$|[\s"\x27;&|>)])/;
  const touchesEnv = /(^|\s|>|>>|\|)\s*(cat|head|tail|less|more|grep|rg|tee|cp|mv|sed|awk|echo|printf|source|\.)\b|>>?\s*\S*\.env/;
  const liveKey = /sk_live_[0-9A-Za-z]{8,}|AKIA[0-9A-Z]{16}|-----BEGIN [A-Z ]*PRIVATE KEY-----|ghp_[0-9A-Za-z]{30,}|xox[abprs]-[0-9A-Za-z-]{10,}/;
  const block = (reason) => { process.stderr.write("hook-protect-secrets: " + reason + "\n"); process.exit(2); };
  if (path && envFile.test(path)) block("refusing to touch " + path + "; secrets live in the environment, not in files the agent edits (DECISIONS.md, Security)");
  if (command && envFile.test(command) && touchesEnv.test(command)) block("refusing a shell command that reads or writes a .env file (DECISIONS.md, Security)");
  if (liveKey.test(content) || liveKey.test(command)) block("content looks like a live credential; use an environment variable declared in lib/env.ts (DECISIONS.md, Security)");
  process.exit(0);
});
'
