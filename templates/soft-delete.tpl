// Created by create-claude-app for decision ad.deletion=soft. See DECISIONS.md.
// Domain tables carry deleted_at (add it with deletedAtColumn()). Reads filter with withLive(),
// deletes call softDelete(); the only hard delete is app/api/cron/purge after 30 days. Dialect
// details (column type, current time, statement execution) come from db/dialect.ts, so this file
// is the same on Postgres and SQLite.
import { isNull, sql, type AnyColumn, type Table } from "drizzle-orm";
import { now, run, timestampColumn } from "@/db/dialect";

/** Use in a schema: `deletedAt: deletedAtColumn()`. */
export function deletedAtColumn() {
  return timestampColumn("deleted_at");
}

/** Any table with an id and a deletedAt column. */
export type SoftDeletable = Table & { id: AnyColumn; deletedAt: AnyColumn };

/** Where-clause fragment: only rows that are not deleted. Combine with and(). */
export function withLive(table: SoftDeletable) {
  return isNull(table.deletedAt);
}

export async function softDelete(table: SoftDeletable, id: string): Promise<void> {
  await run(
    sql`update ${table} set ${sql.identifier(table.deletedAt.name)} = ${now} where ${table.id} = ${id}`,
  );
}

export async function restore(table: SoftDeletable, id: string): Promise<void> {
  await run(
    sql`update ${table} set ${sql.identifier(table.deletedAt.name)} = null where ${table.id} = ${id}`,
  );
}
