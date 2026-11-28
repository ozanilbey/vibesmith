// Created by create-claude-app for decision pe.tenancy=shared. See DECISIONS.md.
// One shared workspace: everyone who signs in sees the same data, and what they may do is decided
// by role (lib/authz.ts), never by who created a row. There is no owner or organisation column and
// no per-row scope to apply, so this module only resolves the signed-in user. A second company
// later is a migration that introduces organisations; revisit pe.tenancy first.

/** Which tenancy answer this module implements. lib/export.ts reads it to know what a scoped query is. */
export type TenancyScope = "teams" | "single" | "shared";
export const scope: TenancyScope = "shared";

export class UnauthorizedError extends Error {
  readonly status = 401;
  constructor(message = "Not signed in") {
    super(message);
    this.name = "UnauthorizedError";
  }
}

/**
 * The signed-in user's id, from the session. Throws UnauthorizedError when signed out. The
 * import is dynamic so this module stays importable without a database.
 */
export async function requireUser(): Promise<{ userId: string }> {
  const { getSession } = await import("@/lib/auth");
  const session = await getSession();
  if (!session) throw new UnauthorizedError();
  return { userId: session.user.id };
}
