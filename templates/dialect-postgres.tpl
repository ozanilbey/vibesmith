// Created by create-claude-app for decision pe.database=postgres. See DECISIONS.md.
// The one file that knows the SQL dialect. Templates that must work on either database (soft
// delete, the purge route) import from here instead of drizzle-orm/pg-core or sqlite-core.
import { sql, type SQL } from "drizzle-orm";
import { timestamp } from "drizzle-orm/pg-core";
import { db } from "@/db";

/** The schema function this dialect uses; tests look for it to recognise a table definition. */
export const tableFunction = "pgTable";

/** A nullable timestamp column (deleted_at and friends). */
export function timestampColumn(name: string) {
  return timestamp(name, { withTimezone: true });
}

/** SQL for the current time, in the representation timestampColumn() stores. */
export const now: SQL = sql`now()`;

/** SQL for the moment `days` days ago, comparable with a timestampColumn(). */
export function daysAgo(days: number): SQL {
  return sql`now() - make_interval(days => ${days})`;
}

/** Run a statement built with sql`` that returns no rows. */
export async function run(statement: SQL): Promise<void> {
  await db.execute(statement);
}
