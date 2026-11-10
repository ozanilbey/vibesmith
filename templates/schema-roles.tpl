// Created by create-claude-app for decision ad.roles=roles. See DECISIONS.md.
// The role vocabulary. With teams (pe.tenancy=teams) the role lives on memberships.role and the
// caller passes it to authorize(); for single-user products user_roles holds one row per user
// with a role, and authorize() looks it up. userId refers to the Better Auth user.id.
import { pgEnum, pgTable, text, timestamp } from "drizzle-orm/pg-core";

export const roleValues = ["owner", "admin", "member"] as const;
export type Role = (typeof roleValues)[number];

export const roleEnum = pgEnum("role", roleValues);

export const userRoles = pgTable("user_roles", {
  userId: text("user_id").primaryKey(),
  role: roleEnum("role").notNull().default("member"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});
