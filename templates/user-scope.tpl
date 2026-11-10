// Created by create-claude-app for decision pe.tenancy=single. See DECISIONS.md.
// Every domain table carries user_id and every query goes through withOwner(). requireUser()
// resolves the signed-in user. Dialect-agnostic on purpose; tests/tenancy asserts on generated
// SQL without a database.
import { and, eq, type Column, type SQL, type Table } from "drizzle-orm";

/** A table that carries the owner boundary. */
export type OwnedTable = Table & { userId: Column };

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
