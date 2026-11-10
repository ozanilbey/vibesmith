// Created by create-claude-app for decision pm.signup (invite or waitlist). See DECISIONS.md.
// Single-use invite tokens. Only the sha256 hash of a token is stored; the token itself is shown
// once to the inviter (or emailed) and checked by lib/invites.ts. drizzle-kit picks this file up
// from db/schema/*.ts.
import { index, pgTable, text, timestamp } from "drizzle-orm/pg-core";

export const invites = pgTable(
  "invites",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    tokenHash: text("token_hash").notNull().unique(),
    email: text("email").notNull(),
    /** User id of the admin who issued the invite. */
    invitedBy: text("invited_by").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    usedAt: timestamp("used_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("invites_email_idx").on(t.email)],
);

export type Invite = typeof invites.$inferSelect;
