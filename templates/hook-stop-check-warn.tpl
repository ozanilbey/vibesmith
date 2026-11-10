#!/bin/sh
# Created by create-claude-app for decision do.stop-check=warn. Claude Code Stop hook.
# Runs `npm run check` when Claude Code wants to end its turn. If it fails, exits 1 with the
# failing output on stderr: Claude Code shows it in the transcript as a warning and the turn ends.
# Skipped when node_modules is missing (nothing installed yet).
# Why: DECISIONS.md (do.stop-check). You chose to see the failure rather than block on it.
# Input: { session_id, stop_hook_active, ... } on stdin. Exit 0 lets the turn end quietly.
cd "${CLAUDE_PROJECT_DIR:-.}" || exit 0
[ -d node_modules ] || exit 0
node -e 'const s=require("./package.json").scripts||{}; process.exit(s.check?0:1)' 2>/dev/null || exit 0
out=$(npm run check 2>&1)
status=$?
if [ "$status" -ne 0 ]; then
  printf 'hook-stop-check-warn: npm run check fails (DECISIONS.md, do.stop-check). The turn ends; this is the next task. Output:\n%s\n' "$(printf '%s' "$out" | tail -n 60)" >&2
  exit 1
fi
exit 0
