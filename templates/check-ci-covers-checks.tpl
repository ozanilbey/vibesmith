#!/usr/bin/env node
// Created by create-claude-app for decision do.ci=github-actions. See DECISIONS.md.
// Fails when CI would not run the checks: the workflow must exist and call `npm run check`, and
// every check:* script must be part of `check`. Prints "ok" otherwise.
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
  for (const name of Object.keys(scripts).filter((s) => s.startsWith("check:"))) {
    if (!scripts.check.includes(`npm run ${name}`))
      problems.push(`\`${name}\` is not part of \`npm run check\``);
  }
}

if (problems.length) {
  for (const p of problems) process.stderr.write(`ci-config: ${p}\n`);
  process.exit(1);
}
process.stdout.write("ok\n");
