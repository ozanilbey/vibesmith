// Created by create-claude-app for decision pe.tenancy=single. See DECISIONS.md.
// Proves the owner scope reaches the SQL. No database: the query is built with Drizzle's
// standalone QueryBuilder (from db/dialect.ts, so it matches the chosen database) and inspected
// with toSQL(); the placeholder is $1 on Postgres and ? on SQLite. Add a case here for every new domain table.
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { boolean, QueryBuilder, table, text } from "@/db/dialect";
import { ownerWhere, publicWhere, withOwner, withPublic } from "@/lib/tenant";

// A stand-in domain table; replace with real tables as they appear.
const notes = table("notes", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  body: text("body").notNull(),
  isPublic: boolean("is_public").notNull().default(false),
});

const qb = new QueryBuilder();
const OWNER = "user_a";
const OTHER = "user_b";

describe("user isolation", () => {
  it("scopes a select to the owner", () => {
    const { sql, params } = qb.select().from(notes).where(withOwner(notes, OWNER)).toSQL();
    expect(sql).toMatch(/"notes"."user_id" = (\$1|\?)/);
    expect(params).toEqual([OWNER]);
  });

  it("keeps the owner scope when more conditions are added", () => {
    const { sql, params } = qb
      .select()
      .from(notes)
      .where(ownerWhere(notes, OWNER, eq(notes.id, "n1")))
      .toSQL();
    expect(sql).toMatch(/"notes"."user_id" = (\$1|\?)/);
    expect(params).toEqual([OWNER, "n1"]);
  });

  it("cannot be built for another user's rows by accident", () => {
    const { params } = qb.select().from(notes).where(withOwner(notes, OWNER)).toSQL();
    expect(params).not.toContain(OTHER);
    expect(() => withOwner(notes, "")).toThrow();
  });
});

describe("public reads", () => {
  it("reads across owners only through is_public, never by user id", () => {
    const { sql, params } = qb.select().from(notes).where(withPublic(notes)).toSQL();
    expect(sql).toMatch(/"notes"."is_public" = (\$1|\?)/);
    expect(sql.split(" where ")[1]).not.toMatch(/user_id/); // the column is selected, never filtered on
    expect([true, 1]).toContain(params[0]); // a boolean on Postgres, 1 on SQLite
  });

  it("keeps the public filter when more conditions are added", () => {
    const { sql, params } = qb
      .select()
      .from(notes)
      .where(publicWhere(notes, eq(notes.id, "n1")))
      .toSQL();
    expect(sql).toMatch(/"notes"."is_public" = (\$1|\?)/);
    expect(params).toHaveLength(2);
    expect(params[1]).toBe("n1");
  });
});
