// Created by create-claude-app for decision ad.roles=permissions. See DECISIONS.md.
// Roles are data: the built-in ones are in roleValues, customers may add their own as free text.
// role_permissions says which actions a role may perform; lib/authz.ts reads it and falls back to
// its static table when a role has no rows. userId refers to the Better Auth user.id.
import { table, text, timestampNow, primaryKey } from "@/db/dialect";

export const roleValues = ["owner", "admin", "member"] as const;
export type Role = (typeof roleValues)[number];

export const userRoles = table("user_roles", {
  userId: text("user_id").primaryKey(),
  role: text("role").notNull().default("member"),
  createdAt: timestampNow("created_at"),
});

export const rolePermissions = table(
  "role_permissions",
  {
    role: text("role").notNull(),
    action: text("action").notNull(),
    // Null means the grant applies everywhere; set it to scope a custom role to one organisation.
    organisationId: text("organisation_id"),
    createdAt: timestampNow("created_at"),
  },
  (t) => [primaryKey({ columns: [t.role, t.action] })],
);
