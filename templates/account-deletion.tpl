// Created by create-claude-app for decision pm.privacy. See DECISIONS.md.
// Deletes everything we hold about one person, in one transaction. EVERY table that holds
// personal data must be listed in personalDataTables, children before parents, or deletion is
// incomplete and the privacy test does not know. Add an entry in the same commit as the table.
import { sql } from "drizzle-orm";

export interface PersonalDataTable {
  /** Database table name as written in the schema file, not the TypeScript export. */
  table: string;
  /** The column that holds the user id. */
  column: string;
}

/**
 * Order matters: rows that reference the user row go first. The names below are Better Auth's
 * defaults; check db/schema/auth.ts if yours differ, and add every domain table that carries
 * user_id (or, with teams, personal data such as invites and waitlist entries keyed by email).
 */
export const personalDataTables: readonly PersonalDataTable[] = [
  // With teams (pe.tenancy=teams) add { table: "memberships", column: "user_id" } first.
  { table: "session", column: "user_id" },
  { table: "account", column: "user_id" },
  // `verification` is keyed by email, not user id, and its rows expire on their own.
  { table: "user", column: "id" },
];

/** Removes the user and every row listed above. Call after the session is revoked. */
export async function deleteAccount(userId: string): Promise<{ deleted: Record<string, number> }> {
  // Imported here so this module loads without a database: tests import the list, not a connection.
  const { db } = await import("@/db");
  const deleted: Record<string, number> = {};
  await db.transaction(async (tx) => {
    for (const { table, column } of personalDataTables) {
      const result = await tx.execute(
        sql`delete from ${sql.identifier(table)} where ${sql.identifier(column)} = ${userId}`,
      );
      deleted[table] = rowCount(result);
    }
  });
  return { deleted };
}

function rowCount(result: unknown): number {
  if (Array.isArray(result)) return (result as { count?: number }).count ?? result.length;
  if (result && typeof result === "object" && "rowCount" in result)
    return Number((result as { rowCount: unknown }).rowCount ?? 0);
  return 0;
}
