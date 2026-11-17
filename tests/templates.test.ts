// Templates that must not assume a database dialect, because the option that writes them does
// not know which database was chosen (examples/README.md, F4).
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { loadBank } from "../src/bank.js";
import { templatesDir } from "../src/templates.js";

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
      expect(names).toEqual(expect.arrayContaining(["timestampColumn", "run", "daysAgo", "now"]));
      if (shared) expect(names).toEqual(shared);
      shared = names;
    }
  });
});
