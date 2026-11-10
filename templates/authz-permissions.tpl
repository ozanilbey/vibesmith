// Created by create-claude-app for decision ad.roles=permissions. See DECISIONS.md.
// The single authorization entry point. Every mutation calls authorize() first. Permissions are
// data in role_permissions; the static table below is the fallback for roles with no rows (and
// the seed for the built-in ones). The database is imported lazily so pure tests can import can()
// without a connection.
import { eq } from "drizzle-orm";
import { roleValues, type Role as BuiltInRole } from "@/db/schema/roles";

export type Action = string;
/** Built-in roles plus any customer-defined role name. */
export type Role = BuiltInRole | (string & {});
export { roleValues };

export interface AuthzUser {
  id: string;
  /** Membership role in the active organisation, when the caller already resolved it. */
  role?: Role;
}

export interface AuthzResource {
  type?: string;
  id?: string;
  organisationId?: string;
}

const memberActions: readonly Action[] = ["content.read", "content.write", "profile.update"];
const adminActions: readonly Action[] = [
  "admin.access",
  "member.invite",
  "member.remove",
  "user.manage",
  "role.manage",
  ...memberActions,
];

/** Static role -> actions. Used when role_permissions has no rows for the role. */
export const permissions: Record<BuiltInRole, readonly Action[]> = {
  owner: ["org.manage", "org.delete", "billing.manage", ...adminActions],
  admin: adminActions,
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

function staticActions(role: Role): readonly Action[] {
  return (permissions as Record<string, readonly Action[] | undefined>)[role] ?? [];
}

/** Pure check against the static table. The async path below consults the database first. */
export function can(
  role: Role,
  action: Action,
  allowed: readonly Action[] = staticActions(role),
): boolean {
  return allowed.includes(action);
}

/** Actions granted to a role: database rows when present, the static table otherwise. */
export async function actionsFor(role: Role, organisationId?: string): Promise<readonly Action[]> {
  const [{ db }, { rolePermissions }] = await Promise.all([
    import("@/db"),
    import("@/db/schema/roles"),
  ]);
  const rows = await db
    .select({ action: rolePermissions.action, organisationId: rolePermissions.organisationId })
    .from(rolePermissions)
    .where(eq(rolePermissions.role, role));
  const scoped = rows.filter(
    (r) => r.organisationId === null || r.organisationId === organisationId,
  );
  return scoped.length > 0 ? scoped.map((r) => r.action) : staticActions(role);
}

export async function roleOf(user: AuthzUser): Promise<Role> {
  if (user.role) return user.role;
  const [{ db }, { userRoles }] = await Promise.all([import("@/db"), import("@/db/schema/roles")]);
  const rows = await db
    .select({ role: userRoles.role })
    .from(userRoles)
    .where(eq(userRoles.userId, user.id))
    .limit(1);
  return rows[0]?.role ?? "member";
}

export async function authorize(
  user: AuthzUser | null | undefined,
  action: Action,
  resource?: AuthzResource,
): Promise<void> {
  if (!user) throw new ForbiddenError(action, "anonymous", resource);
  const role = await roleOf(user);
  const allowed = await actionsFor(role, resource?.organisationId);
  if (!can(role, action, allowed)) throw new ForbiddenError(action, role, resource);
}
