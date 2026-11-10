// Created by create-claude-app for decision ad.roles=roles. See DECISIONS.md.
// The single authorization entry point. Every mutation calls authorize() first. The role comes
// from user.role when the caller has it (the membership role of the active organisation, with
// teams) and from user_roles otherwise. The database is imported lazily so pure tests can import
// can() without a connection.
import { eq } from "drizzle-orm";
import { roleValues, type Role } from "@/db/schema/roles";

export type Action = string;
export type { Role };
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
  ...memberActions,
];

/** Role -> allowed actions. Add a new action here and a test in tests/authz before building UI. */
export const permissions: Record<Role, readonly Action[]> = {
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

export function isRole(value: unknown): value is Role {
  return typeof value === "string" && (roleValues as readonly string[]).includes(value);
}

export function can(role: Role, action: Action): boolean {
  return permissions[role]?.includes(action) ?? false;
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
  if (!can(role, action)) throw new ForbiddenError(action, role, resource);
}
