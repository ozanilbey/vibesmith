// Created by create-claude-app for decision pe.api=rest-openapi. See DECISIONS.md.
// `npm run api:docs`: regenerates public/openapi.json from the registry in app/api/v1/openapi.ts.
// A .mjs file cannot import TypeScript, so this hands over to tsx, which honours the @/ alias.
// The output is then formatted with prettier so check:format and check:openapi agree.
import { spawnSync } from "node:child_process";

const shell = process.platform === "win32";

function run(args) {
  const result = spawnSync("npx", args, { stdio: "inherit", shell });
  if (result.error) {
    console.error(`generate-openapi: ${result.error.message}`);
    process.exit(1);
  }
  if (result.status !== 0) process.exit(result.status ?? 1);
}

run(["tsx", "app/api/v1/openapi.ts", "--write"]);
run(["prettier", "--write", "--log-level", "warn", "public/openapi.json"]);
console.log("generate-openapi: wrote public/openapi.json");
