// Created by create-claude-app for decision pe.database=sqlite. See DECISIONS.md.
// The one file that knows the SQL dialect. Templates that must work on either database (soft
// delete, the purge route) import from here instead of drizzle-orm/pg-core or sqlite-core.
import { sql, type SQL } from "drizzle-orm";
import { integer } from "drizzle-orm/sqlite-core";
import { db } from "@/db";

/** The schema function this dialect uses; tests look for it to recognise a table definition. */
export const tableFunction = "sqliteTable";

/** A nullable timestamp column (deleted_at and friends): seconds since the epoch, read as Date. */
export function timestampColumn(name: string) {
  return integer(name, { mode: "timestamp" });
}

/** SQL for the current time, in the representation timestampColumn() stores. */
export const now: SQL = sql`unixepoch()`;

/** SQL for the moment `days` days ago, comparable with a timestampColumn(). */
export function daysAgo(days: number): SQL {
  return sql`unixepoch() - ${days * 86_400}`;
}

/** Run a statement built with sql`` that returns no rows. */
export async function run(statement: SQL): Promise<void> {
  db.run(statement);
}
