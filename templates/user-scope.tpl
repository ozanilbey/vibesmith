// Created by create-claude-app for decision pe.tenancy=single. See DECISIONS.md.
// Every domain table carries user_id. Writes and private reads go through withOwner(); the one
// sanctioned read across owners is withPublic(), for rows their owner made public, on pages anyone
// may see. requireUser() resolves the signed-in user. Dialect-agnostic on purpose; tests/tenancy
// asserts on generated SQL without a database.
import { and, eq, type Column, type SQL, type Table } from "drizzle-orm";

/** Which tenancy answer this module implements. lib/export.ts reads it to know what a scoped query is. */
export type TenancyScope = "teams" | "single" | "shared";
export const scope: TenancyScope = "single";

/** A table that carries the owner boundary. */
export type OwnedTable = Table & { userId: Column };

/** A table whose rows may be shown to anyone once their owner published them. */
export type PublishableTable = Table & { isPublic: Column };

/** The where-condition that scopes `table` to one user. Combine with and(). */
export function withOwner<T extends OwnedTable>(table: T, userId: string): SQL {
  if (!userId) throw new Error("withOwner: userId is required");
  return eq(table.userId, userId);
}

/** Owner scope plus any further conditions. Undefined conditions are dropped. */
export function ownerWhere<T extends OwnedTable>(
  table: T,
  userId: string,
  ...conditions: (SQL | undefined)[]
): SQL {
  return and(withOwner(table, userId), ...conditions) ?? withOwner(table, userId);
}

/**
 * The sanctioned read across owners: only rows made public, for pages anyone may see. It takes
 * no user id, so it cannot be mistaken for a private read. The column is is_public, declared
 * with boolean() from db/dialect.ts.
 */
export function withPublic<T extends PublishableTable>(table: T): SQL {
  return eq(table.isPublic, true);
}

/** Public filter plus any further conditions. Undefined conditions are dropped. */
export function publicWhere<T extends PublishableTable>(
  table: T,
  ...conditions: (SQL | undefined)[]
): SQL {
  return and(withPublic(table), ...conditions) ?? withPublic(table);
}

export class UnauthorizedError extends Error {
  readonly status = 401;
  constructor(message = "Not signed in") {
    super(message);
    this.name = "UnauthorizedError";
  }
}

/**
 * The signed-in user's id, from the session. Throws UnauthorizedError when signed out. The
 * import is dynamic so this module stays importable without a database (see tests/tenancy).
 */
export async function requireUser(): Promise<{ userId: string }> {
  const { getSession } = await import("@/lib/auth");
  const session = await getSession();
  if (!session) throw new UnauthorizedError();
  return { userId: session.user.id };
}
