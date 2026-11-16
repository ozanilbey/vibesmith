#!/usr/bin/env bash
# Regenerate one example: examples/run.sh <name> [out-dir]
# Runs the CLI with the example's answers file, no scaffold, no install, then copies the
# documents back into examples/<name>/. The full generated tree stays in <out-dir>.
set -euo pipefail
name=$1
out=${2:-$(mktemp -d)}
root=$(cd "$(dirname "$0")/.." && pwd)
ex="$root/examples/$name"
idea=$(node -e 'console.log(JSON.parse(require("fs").readFileSync(process.argv[1],"utf8")).idea)' "$ex/answers.json")
mkdir -p "$out"
rm -rf "$out/$name"
(cd "$root" && npx tsx src/cli.ts "$name" "$idea" --answers "examples/$name/answers.json" --depth thorough --no-scaffold --no-install --dir "$out" ${EXTRA_FLAGS:-})
cp "$out/$name"/{DECISIONS.md,decisions.json,CLAUDE.md,BUILD_PROMPT.md} "$ex/"
mkdir -p "$ex/.claude"
cp "$out/$name/.claude/settings.json" "$ex/.claude/settings.json"
(cd "$out/$name" && find . -type f | sort) > "$ex/files.txt"
echo "examples/$name updated from $out/$name"
