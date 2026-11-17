// Created by create-claude-app for decision pe.database=sqlite. See DECISIONS.md.
// The one file that knows the SQL dialect. Every schema file and every module that must work on
// either database imports from here, never from drizzle-orm/pg-core or sqlite-core. Both dialect
// files export the same names; only this one knows what they map to. It imports the database
// client lazily, inside run(), rows() and runAll(), so schema files that import it (and the
// tests and drizzle-kit that import them) load without a connection or environment. Booleans are integers,
// timestamps are seconds since the epoch (read back as Date), JSON is text.
import { sql, type SQL } from "drizzle-orm";
import {
  index as sqliteIndex,
  integer as sqliteInteger,
  primaryKey as sqlitePrimaryKey,
  QueryBuilder as SqliteQueryBuilder,
  sqliteTable,
  text as sqliteText,
  uniqueIndex as sqliteUniqueIndex,
} from "drizzle-orm/sqlite-core";

/** The name Better Auth's Drizzle adapter wants for this dialect. */
export const authProvider = "sqlite" as const;

/** Define a table: `table("name", { ...columns }, (t) => [index("i").on(t.col)])`. */
export const table = sqliteTable;
export const text = sqliteText;
export const integer = sqliteInteger;
export const index = sqliteIndex;
export const uniqueIndex = sqliteUniqueIndex;
export const primaryKey = sqlitePrimaryKey;
/** Builds queries without a connection, for tests that assert on the generated SQL. */
export const QueryBuilder = SqliteQueryBuilder;

/** A boolean column, stored as 0 or 1. */
export function boolean(name: string) {
  return sqliteInteger(name, { mode: "boolean" });
}

/** A JSON column; narrow it with `.$type<T>()`. */
export function json(name: string) {
  return sqliteText(name, { mode: "json" });
}

/** A text column restricted to a fixed set of values. */
export function enumText<const T extends readonly [string, ...string[]]>(name: string, values: T) {
  return sqliteText(name, { enum: values });
}

/** A nullable timestamp column (deleted_at, expires_at, ...). */
export function timestamp(name: string) {
  return sqliteInteger(name, { mode: "timestamp" });
}

/** A required timestamp that defaults to the time of insert (created_at, updated_at). */
export function timestampNow(name: string) {
  return timestamp(name)
    .notNull()
    .default(sql`(unixepoch())`);
}

/** A text primary key filled with a UUID on insert. */
export function id(name = "id") {
  return sqliteText(name)
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID());
}

/** SQL for the current time, in the representation timestamp() stores. */
export const now: SQL = sql`unixepoch()`;

/** SQL for the moment `days` days ago, comparable with a timestamp() column. */
export function daysAgo(days: number): SQL {
  return sql`unixepoch() - ${days * 86_400}`;
}

/** Run a statement built with sql`` that returns no rows. */
export async function run(statement: SQL): Promise<void> {
  const { db } = await import("@/db");
  db.run(statement);
}

/** Run a statement built with sql`` and return its rows. */
export async function rows(statement: SQL): Promise<Record<string, unknown>[]> {
  const { db } = await import("@/db");
  return db.all<Record<string, unknown>>(statement);
}

/** Run several statements in one transaction; returns the affected row count of each. */
export async function runAll(statements: SQL[]): Promise<number[]> {
  const { db } = await import("@/db");
  // better-sqlite3 transactions are synchronous: the callback must not be async.
  return db.transaction((tx) => statements.map((statement) => tx.run(statement).changes));
}
