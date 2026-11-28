#!/bin/sh
# Created by create-claude-app for decision do.stop-check=block. Claude Code Stop hook.
# Runs the fast checks (`npm run check:fast`: everything in `npm run check` that needs no browser,
# container runtime or network) when Claude Code wants to end its turn. If they fail, exits 2 with
# the failing output on stderr, which keeps the turn going with that output as the next instruction.
# The slow checks run in `npm run check` and in CI; "done" still means all of them pass.
# Claude Code stops retrying after eight consecutive refusals, so a check nobody can fix does
# not loop forever. Skipped when node_modules is missing (nothing installed yet).
# Why: DECISIONS.md (do.stop-check). A turn that ends with a red check is not done.
# Input: { session_id, stop_hook_active, ... } on stdin. Exit 0 lets the turn end.
cd "${CLAUDE_PROJECT_DIR:-.}" || exit 0
[ -d node_modules ] || exit 0
script=$(node -e 'const s=require("./package.json").scripts||{}; process.stdout.write(s["check:fast"]?"check:fast":s.check?"check":"")' 2>/dev/null)
[ -n "$script" ] || exit 0
out=$(npm run "$script" 2>&1)
status=$?
if [ "$status" -ne 0 ]; then
  printf 'hook-stop-check: npm run %s fails, so this turn is not done (DECISIONS.md, do.stop-check). Fix the failure, never the check. Output:\n%s\n' "$script" "$(printf '%s' "$out" | tail -n 60)" >&2
  exit 2
fi
exit 0
