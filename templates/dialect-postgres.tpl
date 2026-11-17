// Created by create-claude-app for decision pe.database=postgres. See DECISIONS.md.
// The one file that knows the SQL dialect. Every schema file and every module that must work on
// either database imports from here, never from drizzle-orm/pg-core or sqlite-core. Both dialect
// files export the same names; only this one knows what they map to. It imports the database
// client lazily, inside run(), rows() and runAll(), so schema files that import it (and the
// tests and drizzle-kit that import them) load without a connection or environment.
import { sql, type SQL } from "drizzle-orm";
import {
  boolean as pgBoolean,
  index as pgIndex,
  integer as pgInteger,
  jsonb,
  pgTable,
  primaryKey as pgPrimaryKey,
  QueryBuilder as PgQueryBuilder,
  text as pgText,
  timestamp as pgTimestamp,
  uniqueIndex as pgUniqueIndex,
} from "drizzle-orm/pg-core";

/** The name Better Auth's Drizzle adapter wants for this dialect. */
export const authProvider = "pg" as const;

/** Define a table: `table("name", { ...columns }, (t) => [index("i").on(t.col)])`. */
export const table = pgTable;
export const text = pgText;
export const integer = pgInteger;
export const boolean = pgBoolean;
export const index = pgIndex;
export const uniqueIndex = pgUniqueIndex;
export const primaryKey = pgPrimaryKey;
/** Builds queries without a connection, for tests that assert on the generated SQL. */
export const QueryBuilder = PgQueryBuilder;

/** A JSON column; narrow it with `.$type<T>()`. */
export function json(name: string) {
  return jsonb(name);
}

/** A text column restricted to a fixed set of values. */
export function enumText<const T extends readonly [string, ...string[]]>(name: string, values: T) {
  return pgText(name, { enum: values });
}

/** A nullable timestamp column (deleted_at, expires_at, ...). */
export function timestamp(name: string) {
  return pgTimestamp(name, { withTimezone: true });
}

/** A required timestamp that defaults to the time of insert (created_at, updated_at). */
export function timestampNow(name: string) {
  return timestamp(name).notNull().defaultNow();
}

/** A text primary key filled with a UUID on insert. */
export function id(name = "id") {
  return pgText(name)
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID());
}

/** SQL for the current time, in the representation timestamp() stores. */
export const now: SQL = sql`now()`;

/** SQL for the moment `days` days ago, comparable with a timestamp() column. */
export function daysAgo(days: number): SQL {
  return sql`now() - make_interval(days => ${days})`;
}

/** Run a statement built with sql`` that returns no rows. */
export async function run(statement: SQL): Promise<void> {
  const { db } = await import("@/db");
  await db.execute(statement);
}

/** Run a statement built with sql`` and return its rows. */
export async function rows(statement: SQL): Promise<Record<string, unknown>[]> {
  const { db } = await import("@/db");
  const result: unknown = await db.execute(statement);
  if (Array.isArray(result)) return result as Record<string, unknown>[];
  if (result && typeof result === "object" && "rows" in result && Array.isArray(result.rows)) {
    return result.rows as Record<string, unknown>[];
  }
  return [];
}

/** Run several statements in one transaction; returns the affected row count of each. */
export async function runAll(statements: SQL[]): Promise<number[]> {
  const { db } = await import("@/db");
  return db.transaction(async (tx) => {
    const counts: number[] = [];
    for (const statement of statements) {
      const result: unknown = await tx.execute(statement);
      const count = (result as { count?: unknown; rowCount?: unknown }) ?? {};
      counts.push(Number(count.count ?? count.rowCount ?? 0));
    }
    return counts;
  });
}
