// Tests: the templates as text. Dialect-free schema templates (F4), the CI coverage script, labelled
// form controls and the a11y lint fragments (F20).

// Modules
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { loadBank } from "../src/bank.js";
import { claudeWords } from "../src/adapters/claude-code/index.js";
import { fillPlaceholders, renderTemplate, templateVars, templatesDir } from "../src/templates.js";

const bank = await loadBank({ words: claudeWords });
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
    const out = fillPlaceholders("<p>{{idea_jsx}}</p>", templateVars({ name: "x", idea: `a company's "tool" for <b> & {c}` }, claudeWords));
    expect(out).toBe("<p>a company&apos;s &quot;tool&quot; for &lt;b&gt; &amp; &#123;c&#125;</p>");
    expect(fillPlaceholders("{{name}} {{idea}}", templateVars({ name: "n", idea: "it's" }, claudeWords))).toBe("n it's");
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

// `npm run check` is `npm run check:fast && <slow checks>`, so the CI coverage script has to
// follow `npm run <script>` references to see that every check:* is reachable (F8).
describe("the CI coverage check follows nested npm run scripts (F8)", () => {
  const covers = async (scripts: Record<string, string>) => {
    const dir = await mkdtemp(join(tmpdir(), "cca-covers-"));
    await mkdir(join(dir, ".github/workflows"), { recursive: true });
    await mkdir(join(dir, "scripts"), { recursive: true });
    await writeFile(join(dir, ".github/workflows/ci.yml"), "steps:\n  - run: npm run check\n");
    await writeFile(join(dir, "package.json"), JSON.stringify({ name: "x", scripts }));
    await writeFile(join(dir, "scripts/check-ci-covers-checks.mjs"), await renderTemplate("check-ci-covers-checks", templateVars({ name: "x", idea: "y" }, claudeWords)));
    const r = spawnSync(process.execPath, ["scripts/check-ci-covers-checks.mjs"], { cwd: dir, encoding: "utf8" });
    await rm(dir, { recursive: true, force: true });
    return { code: r.status ?? -1, stderr: r.stderr };
  };

  it("accepts a check that reaches every check:* through check:fast", async () => {
    const r = await covers({ "check:types": "tsc --noEmit", "check:lint": "eslint .", "check:e2e": "playwright test", "check:fast": "npm run check:types && npm run check:lint", check: "npm run check:fast && npm run check:e2e" });
    expect(r.stderr).toBe("");
    expect(r.code).toBe(0);
  });

  it("still fails when a check:* is reachable from nowhere", async () => {
    const r = await covers({ "check:types": "tsc --noEmit", "check:lint": "eslint .", "check:fast": "npm run check:types", check: "npm run check:fast" });
    expect(r.code).toBe(1);
    expect(r.stderr).toContain("check:lint");
  });
});

describe("form controls in JSX templates are labelled (matrix finding F20)", () => {
  // ds.accessibility=aa turns every jsx-a11y recommended rule into an error. A <label> must carry
  // htmlFor and the control it names an id; a bare control must have an aria-label.
  it("every <label> has htmlFor and every input, textarea and select has an id or aria-label", async () => {
    const { readdir } = await import("node:fs/promises");
    const problems: string[] = [];
    for (const file of (await readdir(templatesDir)).filter((f) => f.endsWith(".tpl"))) {
      const text = await read(file.replace(/\.tpl$/, ""));
      if (!/<(label|input|textarea|select)\b/.test(text)) continue;
      for (const m of text.matchAll(/<label\b[^>]*>/g)) if (!/\bhtmlFor=/.test(m[0])) problems.push(`${file}: <label> without htmlFor`);
      for (const m of text.matchAll(/<(input|textarea|select)\b[^>]*>/gs)) if (!/\bid=/.test(m[0]) && !/\baria-label=/.test(m[0]) && !/type="(submit|hidden)"/.test(m[0])) problems.push(`${file}: <${m[1]}> without id or aria-label`);
    }
    expect(problems).toEqual([]);
  });
});

describe("the a11y lint fragments keep jsx-a11y's own judgement about which rules are off (matrix finding F20)", () => {
  // The recommended config lists every rule, three of them "off" (a deprecated one among them).
  // The fragments change the level of the rules that are on; they do not switch on the others.
  const plugin = `export default { flatConfigs: { recommended: { rules: { "jsx-a11y/alt-text": "error", "jsx-a11y/label-has-for": "off", "jsx-a11y/control-has-associated-label": ["off", { ignoreElements: ["audio"] }], "jsx-a11y/no-autofocus": ["error", { ignoreNonDOM: true }] } } } };\n`;
  // The plugin arrives the way it does in a generated project: registered by eslint-config-next's
  // core-web-vitals config, not as a dependency of its own (F24: its declared peer range stops at
  // ESLint 9 while create-next-app ships 10, so a root-level entry fails npm install).
  const nextVitals = `import jsxA11y from "../../plugin.js";\nexport default [{ name: "next/core-web-vitals", plugins: { "@next/next": {}, "jsx-a11y": jsxA11y } }];\n`;
  async function load(template: string): Promise<Record<string, unknown>> {
    const dir = await mkdtemp(join(tmpdir(), "cca-a11y-"));
    await writeFile(join(dir, "plugin.js"), plugin);
    await mkdir(join(dir, "node_modules/eslint-config-next"), { recursive: true });
    await writeFile(join(dir, "node_modules/eslint-config-next/package.json"), JSON.stringify({ name: "eslint-config-next", type: "module", exports: { "./core-web-vitals": "./core-web-vitals.js" } }));
    await writeFile(join(dir, "node_modules/eslint-config-next/core-web-vitals.js"), nextVitals);
    await writeFile(join(dir, "package.json"), JSON.stringify({ type: "module" }));
    const source = await renderTemplate(template, templateVars({ name: "x", idea: "x" }, claudeWords));
    expect(source).not.toContain('from "eslint-plugin-jsx-a11y"');
    await writeFile(join(dir, "a11y.mjs"), source);
    const mod = (await import(join(dir, "a11y.mjs"))) as { default: { rules: Record<string, unknown> }[] };
    await rm(dir, { recursive: true, force: true });
    return mod.default[0]!.rules;
  }

  it("eslint-a11y (aa) raises the rules that are on to errors, keeps their options, and leaves the off rules out", async () => {
    const rules = await load("eslint-a11y");
    expect(rules).toEqual({ "jsx-a11y/alt-text": "error", "jsx-a11y/no-autofocus": ["error", { ignoreNonDOM: true }] });
  });

  it("eslint-a11y-warn (best-effort) does the same at warning level", async () => {
    const rules = await load("eslint-a11y-warn");
    expect(rules).toEqual({ "jsx-a11y/alt-text": "warn", "jsx-a11y/no-autofocus": ["warn", { ignoreNonDOM: true }] });
  });
});
