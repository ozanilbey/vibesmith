// Created by create-claude-app for decision ad.roles=permissions. See DECISIONS.md.
// Roles are data: the built-in ones are in roleValues, customers may add their own as free text.
// role_permissions says which actions a role may perform; lib/authz.ts reads it and falls back to
// its static table when a role has no rows. userId refers to the Better Auth user.id.
import { pgTable, primaryKey, text, timestamp } from "drizzle-orm/pg-core";

export const roleValues = ["owner", "admin", "member"] as const;
export type Role = (typeof roleValues)[number];

export const userRoles = pgTable("user_roles", {
  userId: text("user_id").primaryKey(),
  role: text("role").notNull().default("member"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const rolePermissions = pgTable(
  "role_permissions",
  {
    role: text("role").notNull(),
    action: text("action").notNull(),
    // Null means the grant applies everywhere; set it to scope a custom role to one organisation.
    organisationId: text("organisation_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [primaryKey({ columns: [t.role, t.action] })],
);
