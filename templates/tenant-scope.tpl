// Created by create-claude-app for decision pe.tenancy=teams. See DECISIONS.md.
// Every query on a domain table goes through withTenant(); a query without a tenant scope is a
// bug. requireOrganisation() resolves the active organisation for the signed-in user.
// Dialect-agnostic on purpose; tests/tenancy asserts on generated SQL without a database.
import { and, eq, type Column, type SQL, type Table } from "drizzle-orm";

/** Which tenancy answer this module implements. lib/export.ts reads it to know what a scoped query is. */
export type TenancyScope = "teams" | "single" | "shared";
export const scope: TenancyScope = "teams";

/** A table that carries the tenant boundary. */
export type TenantTable = Table & { organisationId: Column };

/** The where-condition that scopes `table` to one organisation. Combine with and(). */
export function withTenant<T extends TenantTable>(table: T, organisationId: string): SQL {
  if (!organisationId) throw new Error("withTenant: organisationId is required");
  return eq(table.organisationId, organisationId);
}

/** Tenant scope plus any further conditions. Undefined conditions are dropped. */
export function tenantWhere<T extends TenantTable>(
  table: T,
  organisationId: string,
  ...conditions: (SQL | undefined)[]
): SQL {
  return and(withTenant(table, organisationId), ...conditions) ?? withTenant(table, organisationId);
}

export class UnauthorizedError extends Error {
  readonly status = 401;
  constructor(message = "Not signed in") {
    super(message);
    this.name = "UnauthorizedError";
  }
}

export interface TenantContext {
  userId: string;
  organisationId: string;
  role: string;
}

const ACTIVE_ORGANISATION_COOKIE = "active_organisation";

/**
 * The signed-in user's active organisation, verified against memberships. The active choice is
 * remembered in a cookie; without one, the first membership wins. Throws UnauthorizedError.
 * Imports are dynamic so this module stays importable without a database (see tests/tenancy).
 */
export async function requireOrganisation(): Promise<TenantContext> {
  const [{ getSession }, { cookies }, { db }, { memberships }] = await Promise.all([
    import("@/lib/auth"),
    import("next/headers"),
    import("@/db"),
    import("@/db/schema/organisations"),
  ]);
  const session = await getSession();
  if (!session) throw new UnauthorizedError();
  const userId = session.user.id;
  const wanted = (await cookies()).get(ACTIVE_ORGANISATION_COOKIE)?.value;

  const rows = await db
    .select({ organisationId: memberships.organisationId, role: memberships.role })
    .from(memberships)
    .where(
      wanted
        ? and(eq(memberships.userId, userId), eq(memberships.organisationId, wanted))
        : eq(memberships.userId, userId),
    )
    .limit(1);
  const membership = rows[0];
  if (!membership) throw new UnauthorizedError("No organisation for this user");
  return { userId, organisationId: membership.organisationId, role: membership.role };
}
