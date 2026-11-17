// Created by create-claude-app for decision pe.api=rest-openapi. See DECISIONS.md.
// The OpenAPI registry. Every handler under app/api/v1 calls register() with the zod schemas it
// actually uses, so the document cannot drift from behaviour. `npm run api:docs` runs this file
// with --write (via tsx), imports every app/api/v1/**/route.ts so they register, and writes
// public/openapi.json. Route modules must not open connections at import time.
import {
  createDocument,
  type ZodOpenApiOperationObject,
  type ZodOpenApiPathsObject,
} from "zod-openapi";

export type Method = "get" | "post" | "put" | "patch" | "delete";

const paths: ZodOpenApiPathsObject = {};

/** Register an operation. Call at module level in the route file that implements it. */
export function register(path: string, method: Method, operation: ZodOpenApiOperationObject): void {
  const item = (paths[path] ??= {});
  item[method] = operation;
}

export function buildDocument() {
  return createDocument({
    openapi: "3.1.0",
    info: {
      title: "{{name}} API",
      version: "1.0.0",
      description: "{{idea}}",
    },
    servers: [{ url: "/" }],
    components: {
      securitySchemes: {
        apiKey: { type: "http", scheme: "bearer", description: "API key from lib/api-keys.ts" },
      },
    },
    // Every operation needs an API key unless it says `security: []` (the health endpoint does).
    // Declared here so the scheme is used even before the first authenticated endpoint exists;
    // Redocly rejects an unused scheme.
    security: [{ apiKey: [] }],
    paths,
  });
}

async function writeDocument() {
  const [{ readdirSync, statSync, writeFileSync, mkdirSync }, { join }, { pathToFileURL }] =
    await Promise.all([import("node:fs"), import("node:path"), import("node:url")]);
  const routes: string[] = [];
  const walk = (dir: string) => {
    for (const entry of readdirSync(dir)) {
      const full = join(dir, entry);
      if (statSync(full).isDirectory()) walk(full);
      else if (entry === "route.ts") routes.push(full);
    }
  };
  const root = join(process.cwd(), "app/api/v1");
  walk(root);
  for (const route of routes) await import(pathToFileURL(route).href);
  mkdirSync(join(process.cwd(), "public"), { recursive: true });
  writeFileSync(
    join(process.cwd(), "public/openapi.json"),
    JSON.stringify(buildDocument(), null, 2) + "\n",
  );
  // No console here: app code may not log through it. scripts/generate-openapi.mjs reports.
}

// Only when run directly as `tsx app/api/v1/openapi.ts --write`, never when Next imports it.
if (
  typeof process !== "undefined" &&
  process.argv.includes("--write") &&
  process.argv[1] &&
  import.meta.url.endsWith(process.argv[1].replace(/\\/g, "/").replace(/^.*\/app\//, "app/"))
) {
  void writeDocument();
}
