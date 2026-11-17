// Created by create-claude-app for decision ad.roles=roles. See DECISIONS.md.
// The role vocabulary. With teams (pe.tenancy=teams) the role lives on memberships.role and the
// caller passes it to authorize(); for single-user products user_roles holds one row per user
// with a role, and authorize() looks it up. userId refers to the Better Auth user.id.
import { table, text, enumText, timestampNow } from "@/db/dialect";

export const roleValues = ["owner", "admin", "member"] as const;
export type Role = (typeof roleValues)[number];

export const userRoles = table("user_roles", {
  userId: text("user_id").primaryKey(),
  role: enumText("role", roleValues).notNull().default("member"),
  createdAt: timestampNow("created_at"),
});
