// Created by create-claude-app for decision ad.roles=admin-flag. See DECISIONS.md.
// The single authorization entry point. Every mutation calls authorize() first. Two roles for
// now; upgrading to more is a change to this file and db/schema/roles.ts, not to the callers.
// The database is imported lazily so pure tests can import can() without a connection.
import { eq } from "drizzle-orm";
import { roleValues, type Role } from "@/db/schema/roles";

export type Action = string;
export type { Role };
export { roleValues };

export interface AuthzUser {
  id: string;
  /** Set when the caller already knows; otherwise looked up in admin_flags. */
  isAdmin?: boolean;
}

export interface AuthzResource {
  type?: string;
  id?: string;
}

const memberActions: readonly Action[] = ["content.read", "content.write", "profile.update"];

/** Role -> allowed actions. Add a new action here and a test in tests/authz before building UI. */
export const permissions: Record<Role, readonly Action[]> = {
  admin: ["admin.access", "user.manage", ...memberActions],
  member: memberActions,
};

export class ForbiddenError extends Error {
  constructor(
    public readonly action: Action,
    public readonly role: Role | "anonymous",
    public readonly resource?: AuthzResource,
  ) {
    super(`${role} may not ${action}${resource?.type ? ` on ${resource.type}` : ""}`);
    this.name = "ForbiddenError";
  }
}

export function can(role: Role, action: Action): boolean {
  return permissions[role]?.includes(action) ?? false;
}

export async function roleOf(user: AuthzUser): Promise<Role> {
  if (typeof user.isAdmin === "boolean") return user.isAdmin ? "admin" : "member";
  const [{ db }, { adminFlags }] = await Promise.all([import("@/db"), import("@/db/schema/roles")]);
  const rows = await db
    .select({ userId: adminFlags.userId })
    .from(adminFlags)
    .where(eq(adminFlags.userId, user.id))
    .limit(1);
  return rows.length > 0 ? "admin" : "member";
}

export async function authorize(
  user: AuthzUser | null | undefined,
  action: Action,
  resource?: AuthzResource,
): Promise<void> {
  if (!user) throw new ForbiddenError(action, "anonymous", resource);
  const role = await roleOf(user);
  if (!can(role, action)) throw new ForbiddenError(action, role, resource);
}
