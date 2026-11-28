// Templates that must not assume a database dialect, because the option that writes them does
// not know which database was chosen (examples/README.md, F4).
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { loadBank } from "../src/bank.js";
import { render, templatesDir } from "../src/templates.js";

const bank = await loadBank();
const read = (key: string) => readFile(join(templatesDir, `${key}.tpl`), "utf8");

describe("soft delete is dialect-free", () => {
  it("the soft-delete templates import nothing from pg-core and run no Postgres-only SQL", async () => {
    for (const key of ["soft-delete", "purge-cron", "test-soft-delete-schema"]) {
      const src = await read(key);
      expect(src, key).not.toMatch(/drizzle-orm\/pg-core|drizzle-orm\/sqlite-core/);
      expect(src, key).not.toMatch(/db\.execute|make_interval|now\(\)/);
    }
  });

  it("both database options write db/dialect.ts with the same exports", async () => {
    const q = bank.questions.get("pe.database")!.question;
    const exportsOf = (src: string) => [...src.matchAll(/^export (?:async )?(?:function|const|type) (\w+)/gm)].map((m) => m[1]!).sort();
    let shared: string[] | null = null;
    for (const o of q.options) {
      const dialect = o.actions.find((a) => a.type === "write_file" && a.path === "db/dialect.ts");
      expect(dialect, `${o.value} writes db/dialect.ts`).toBeDefined();
      const names = exportsOf(await read((dialect as { template: string }).template));
      expect(names).toEqual(expect.arrayContaining(["table", "text", "integer", "boolean", "json", "enumText", "timestamp", "timestampNow", "id", "index", "uniqueIndex", "primaryKey", "QueryBuilder", "authProvider", "now", "daysAgo", "run", "rows"]));
      if (shared) expect(names).toEqual(shared);
      shared = names;
    }
  });
});

describe("every other template is dialect-free (F15)", () => {
  it("only db/index.ts and db/dialect.ts import a Drizzle dialect or name the Better Auth provider", async () => {
    const { readdir } = await import("node:fs/promises");
    const allowed = new Set(["dialect-postgres", "dialect-sqlite", "db-client-postgres", "db-client-sqlite", "drizzle-config-postgres", "drizzle-config-sqlite"]);
    const offenders: string[] = [];
    for (const file of await readdir(templatesDir)) {
      if (!file.endsWith(".tpl")) continue;
      const key = file.replace(/\.tpl$/, "");
      if (allowed.has(key)) continue;
      const src = await readFile(join(templatesDir, file), "utf8");
      if (/drizzle-orm\/(pg-core|sqlite-core|postgres-js|better-sqlite3)|\bpgTable\("|\bsqliteTable\("|db\.execute\(|\.defaultNow\(\)|provider: "(pg|sqlite)"/.test(src)) offenders.push(key);
    }
    expect(offenders).toEqual([]);
  });
});

describe("templates on the non-recommended path pass their own gates (F14, F16)", () => {
  it("the OpenAPI registry and the WebSocket server do not log through console", async () => {
    expect(await read("openapi-registry")).not.toMatch(/console\./);
    expect(await read("ws-server")).not.toMatch(/console\./);
  });

  it("the OpenAPI document uses its API key scheme at document level and the health endpoint opts out", async () => {
    expect(await read("openapi-registry")).toMatch(/security: \[\{ apiKey: \[\] \}\]/);
    expect(await read("api-health")).toMatch(/security: \[\]/);
  });

  it("the i18n lint fragment exempts the screens other decisions scaffold in English", async () => {
    const src = await read("eslint-i18next");
    for (const path of ["app/page.tsx", "app/(admin)/**", "app/(public)/waitlist/**", "components/consent-banner.tsx", "components/impersonation-banner.tsx", "components/ui/**"]) {
      expect(src, path).toContain(`"${path}"`);
    }
  });
});

describe("schema files stay importable without a database", () => {
  it("db/dialect.ts never imports @/db at module load; run(), rows() and runAll() import it when called", async () => {
    for (const key of ["dialect-postgres", "dialect-sqlite"]) {
      const src = await read(key);
      expect(src, key).not.toMatch(/^import .* from "@\/db";/m);
      expect(src, key).toMatch(/await import\("@\/db"\)/);
      expect(src, key).toMatch(/export async function runAll\(/);
    }
  });

  it("account deletion runs its statements through the dialect, not through tx.execute", async () => {
    const src = await read("account-deletion");
    expect(src).not.toMatch(/\.execute\(/);
    expect(src).toMatch(/runAll\(/);
  });
});

describe("the idea text is escaped where it lands in JSX (F17)", () => {
  it("{{idea_jsx}} escapes quotes, braces and angle brackets", () => {
    const out = render("<p>{{idea_jsx}}</p>", { name: "x", idea: `a company's "tool" for <b> & {c}` });
    expect(out).toBe("<p>a company&apos;s &quot;tool&quot; for &lt;b&gt; &amp; &#123;c&#125;</p>");
    expect(render("{{name}} {{idea}}", { name: "n", idea: "it's" })).toBe("n it's");
  });

  it("templates that put the idea in JSX text use {{idea_jsx}}", async () => {
    // Templates that only mention the idea in a comment keep the raw form.
    expect(await read("starter-page")).toMatch(/>\{\{idea_jsx\}\}</);
    expect(await read("starter-page")).not.toMatch(/\{\{idea\}\}/);
  });
});

describe("transactions work on better-sqlite3 (F18)", () => {
  it("no template passes an async callback to db.transaction; multi-statement writes go through runAll()", async () => {
    const { readdir } = await import("node:fs/promises");
    const offenders: string[] = [];
    for (const file of await readdir(templatesDir)) {
      if (!file.endsWith(".tpl") || file === "dialect-postgres.tpl") continue;
      const src = await readFile(join(templatesDir, file), "utf8");
      if (/\.transaction\(\s*async/.test(src)) offenders.push(file);
    }
    expect(offenders).toEqual([]);
    expect(await read("moderation")).toMatch(/runAll\(/);
  });
});

describe("tenancy for internal tools and public content (F5)", () => {
  it("the single-user scope offers a sanctioned public read and its isolation test covers it", async () => {
    const scope = await read("user-scope");
    expect(scope).toMatch(/export function withPublic</);
    expect(scope).toMatch(/export function publicWhere</);
    const test = await read("test-user-isolation");
    expect(test).toMatch(/withPublic\(/);
    expect(test).toMatch(/is_public/);
  });

  it("the shared-workspace scope resolves the signed-in user and scopes nothing by row", async () => {
    const scope = await read("shared-scope");
    expect(scope).toMatch(/export async function requireUser\(/);
    expect(scope).toMatch(/export class UnauthorizedError/);
    expect(scope).not.toMatch(/withOwner|withTenant|organisationId|userId: Column/);
  });

  it("every tenancy module names its scope kind and the export guard honours a shared workspace", async () => {
    for (const [key, kind] of [["tenant-scope", "teams"], ["user-scope", "single"], ["shared-scope", "shared"]] as const) {
      expect(await read(key), key).toContain(`export const scope: TenancyScope = "${kind}";`);
    }
    const exportCsv = await read("export-csv");
    expect(exportCsv).toMatch(/import \{ scope \} from "@\/lib\/tenant";/);
    expect(exportCsv).toMatch(/scope === "shared"/);
    expect(await read("test-export-isolation")).toMatch(/scope === "shared"/);
  });
});
