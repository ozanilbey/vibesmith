// Created by create-claude-app for decision ad.deletion=soft. See DECISIONS.md.
// Every domain table in db/schema must have deletedAt. Infrastructure tables owned by other
// decisions (auth, audit, billing, flags, roles, moderation, ...) are exempt by file name, and a
// schema file may opt out with the comment `// soft-delete: exempt`. On a fresh scaffold there are
// no domain tables, so this passes trivially and starts biting with the first one you add. A
// table is any file that calls table() from db/dialect.ts (or pgTable()/sqliteTable() directly).
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const schemaDir = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "db", "schema");
const exemptFiles = new Set([
  "index",
  "auth",
  "audit",
  "billing",
  "flags",
  "roles",
  "moderation",
  "api-keys",
  "invites",
  "waitlist",
  "organisations",
]);

function schemaFiles(): string[] {
  try {
    return readdirSync(schemaDir).filter(
      (f) => f.endsWith(".ts") && !exemptFiles.has(f.replace(/\.ts$/, "")),
    );
  } catch {
    return [];
  }
}

describe("soft delete schema convention", () => {
  it("every domain table file defines deletedAt", () => {
    const offenders = schemaFiles().filter((file) => {
      const source = readFileSync(join(schemaDir, file), "utf8");
      if (!/\b(table|pgTable|sqliteTable)\(/.test(source)) return false;
      if (source.includes("// soft-delete: exempt")) return false;
      return !source.includes("deletedAt");
    });
    expect(offenders, `schema files without deletedAt: ${offenders.join(", ")}`).toEqual([]);
  });
});
