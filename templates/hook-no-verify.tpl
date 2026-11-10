#!/bin/sh
# Created by create-claude-app for decision do.precommit=husky. Claude Code PreToolUse hook for Bash.
# Blocks (exit 2, reason on stderr) any git commit, push or merge that bypasses hooks with
# --no-verify or -n, and HUSKY=0 / core.hooksPath overrides.
# Why: DECISIONS.md (do.precommit) says fast checks run before every commit. A check that is
# wrong gets fixed; it does not get skipped.
# Input: the tool call JSON on stdin ({ tool_name, tool_input: { command } }). Exit 0 lets the call through.
node -e '
let raw = "";
process.stdin.on("data", (chunk) => (raw += chunk));
process.stdin.on("end", () => {
  let call = {};
  try { call = JSON.parse(raw || "{}"); } catch { process.exit(0); }
  const command = String((call.tool_input || {}).command || "");
  const block = (reason) => { process.stderr.write("hook-no-verify: " + reason + " (DECISIONS.md, do.precommit)\n"); process.exit(2); };
  const gitCall = /\bgit\b[^;&|]*\b(commit|push|merge|rebase)\b[^;&|]*/g;
  for (const m of command.match(gitCall) || []) {
    if (/\s--no-verify\b/.test(m)) block("refusing --no-verify; fix the failing check instead of skipping the pre-commit hook");
    if (/\bcommit\b/.test(m) && /\s-[a-zA-Z]*n[a-zA-Z]*\b(?!\S)/.test(m.replace(/\s-m\s+("[^"]*"|\x27[^\x27]*\x27|\S+)/g, " "))) block("refusing -n (no-verify) on git commit; fix the failing check instead");
  }
  if (/\bHUSKY=0\b|core\.hooksPath/.test(command)) block("refusing to disable git hooks; fix the failing check instead");
  process.exit(0);
});
'
