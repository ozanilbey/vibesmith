// Created by create-claude-app for decision ad.deletion=soft. See DECISIONS.md.
// Domain tables carry deleted_at (add it with deletedAtColumn()). Reads filter with withLive(),
// deletes call softDelete(); the only hard delete is app/api/cron/purge after 30 days.
import { isNull, sql } from "drizzle-orm";
import { timestamp, type AnyPgColumn, type PgTable } from "drizzle-orm/pg-core";
import { db } from "@/db";

/** Use in a schema: `deletedAt: deletedAtColumn()`. */
export function deletedAtColumn() {
  return timestamp("deleted_at", { withTimezone: true });
}

/** Any table with an id and a deletedAt column. */
export type SoftDeletable = PgTable & { id: AnyPgColumn; deletedAt: AnyPgColumn };

/** Where-clause fragment: only rows that are not deleted. Combine with and(). */
export function withLive(table: SoftDeletable) {
  return isNull(table.deletedAt);
}

export async function softDelete(table: SoftDeletable, id: string): Promise<void> {
  await db.execute(
    sql`update ${table} set ${sql.identifier(table.deletedAt.name)} = now() where ${table.id} = ${id}`,
  );
}

export async function restore(table: SoftDeletable, id: string): Promise<void> {
  await db.execute(
    sql`update ${table} set ${sql.identifier(table.deletedAt.name)} = null where ${table.id} = ${id}`,
  );
}
