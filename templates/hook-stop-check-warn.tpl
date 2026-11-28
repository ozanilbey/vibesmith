#!/bin/sh
# Created by create-claude-app for decision do.stop-check=warn. Claude Code Stop hook.
# Runs the fast checks (`npm run check:fast`: everything in `npm run check` that needs no browser,
# container runtime or network) when Claude Code wants to end its turn. If they fail, exits 1 with
# the failing output on stderr: Claude Code shows it in the transcript as a warning and the turn ends.
# The slow checks run in `npm run check` and in CI; "done" still means all of them pass.
# Skipped when node_modules is missing (nothing installed yet).
# Why: DECISIONS.md (do.stop-check). You chose to see the failure rather than block on it.
# Input: { session_id, stop_hook_active, ... } on stdin. Exit 0 lets the turn end quietly.
cd "${CLAUDE_PROJECT_DIR:-.}" || exit 0
[ -d node_modules ] || exit 0
script=$(node -e 'const s=require("./package.json").scripts||{}; process.stdout.write(s["check:fast"]?"check:fast":s.check?"check":"")' 2>/dev/null)
[ -n "$script" ] || exit 0
out=$(npm run "$script" 2>&1)
status=$?
if [ "$status" -ne 0 ]; then
  printf 'hook-stop-check-warn: npm run %s fails (DECISIONS.md, do.stop-check). The turn ends; this is the next task. Output:\n%s\n' "$script" "$(printf '%s' "$out" | tail -n 60)" >&2
  exit 1
fi
exit 0
