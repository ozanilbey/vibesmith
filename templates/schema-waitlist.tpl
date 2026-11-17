// Created by create-claude-app for decision pm.signup=waitlist. See DECISIONS.md.
// People who asked for access. Approval from the admin UI issues an invite (lib/invites.ts) and
// stamps invitedAt; the row stays so the same email is not invited twice. This table holds
// personal data: list it in lib/account-deletion.ts.
import { table, text, timestamp, timestampNow, id } from "@/db/dialect";

export const waitlist = table("waitlist", {
  id: id(),
  email: text("email").notNull().unique(),
  /** Optional free text from the form, for example what they want to use {{name}} for. */
  note: text("note"),
  createdAt: timestampNow("created_at"),
  invitedAt: timestamp("invited_at"),
  inviteId: text("invite_id"),
});

export type WaitlistEntry = typeof waitlist.$inferSelect;
