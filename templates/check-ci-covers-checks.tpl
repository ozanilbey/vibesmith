#!/usr/bin/env node
// Created by create-claude-app for decision do.ci=github-actions. See DECISIONS.md.
// Fails when CI would not run the checks: the workflow must exist and call `npm run check`, and
// every check:* script must be reachable from `check`, directly or through a script it runs
// (`check` is `npm run check:fast && <slow checks>`). Prints "ok" otherwise.
import { readFileSync, existsSync } from "node:fs";

const workflowPath = ".github/workflows/ci.yml";
const pkg = JSON.parse(readFileSync("package.json", "utf8"));
const scripts = pkg.scripts ?? {};
const problems = [];

if (!existsSync(workflowPath)) problems.push(`${workflowPath} does not exist`);
else if (!readFileSync(workflowPath, "utf8").includes("npm run check"))
  problems.push(`${workflowPath} does not run \`npm run check\``);

if (typeof scripts.check !== "string") problems.push("package.json has no `check` script");
else {
  // Every script `check` runs, following `npm run <script>` through the scripts it runs in turn.
  const reachable = new Set();
  const visit = (name) => {
    if (reachable.has(name) || typeof scripts[name] !== "string") return;
    reachable.add(name);
    for (const m of scripts[name].matchAll(/npm run ([a-z0-9:_-]+)/g)) visit(m[1]);
  };
  visit("check");
  for (const name of Object.keys(scripts).filter((s) => s.startsWith("check:"))) {
    if (!reachable.has(name)) problems.push(`\`${name}\` is not part of \`npm run check\``);
  }
}

if (problems.length) {
  for (const p of problems) process.stderr.write(`ci-config: ${p}\n`);
  process.exit(1);
}
process.stdout.write("ok\n");
