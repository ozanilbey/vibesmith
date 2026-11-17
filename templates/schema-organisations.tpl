// Created by create-claude-app for decision pe.tenancy=teams. See DECISIONS.md.
// The tenant boundary. Every domain table carries organisation_id referencing organisations.id
// and is queried through withTenant() from lib/tenant.ts.
import { table, text, timestampNow, index, uniqueIndex } from "@/db/dialect";

export const organisations = table("organisations", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  createdAt: timestampNow("created_at"),
  updatedAt: timestampNow("updated_at"),
});

export const memberships = table(
  "memberships",
  {
    id: text("id").primaryKey(),
    organisationId: text("organisation_id")
      .notNull()
      .references(() => organisations.id, { onDelete: "cascade" }),
    // References user.id in db/schema/auth.ts; kept as text so this file does not depend on auth.
    userId: text("user_id").notNull(),
    role: text("role").notNull().default("member"),
    createdAt: timestampNow("created_at"),
  },
  (table) => [
    uniqueIndex("memberships_org_user").on(table.organisationId, table.userId),
    index("memberships_user").on(table.userId),
  ],
);

export type Organisation = typeof organisations.$inferSelect;
export type Membership = typeof memberships.$inferSelect;
