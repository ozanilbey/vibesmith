// Created by create-claude-app for decision pm.signup=waitlist. See DECISIONS.md.
// People who asked for access. Approval from the admin UI issues an invite (lib/invites.ts) and
// stamps invitedAt; the row stays so the same email is not invited twice. This table holds
// personal data: list it in lib/account-deletion.ts.
import { pgTable, text, timestamp } from "drizzle-orm/pg-core";

export const waitlist = pgTable("waitlist", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  email: text("email").notNull().unique(),
  /** Optional free text from the form, for example what they want to use {{name}} for. */
  note: text("note"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  invitedAt: timestamp("invited_at", { withTimezone: true }),
  inviteId: text("invite_id"),
});

export type WaitlistEntry = typeof waitlist.$inferSelect;
