// Created by create-claude-app for decision ad.roles=admin-flag. See DECISIONS.md.
// Better Auth owns the `user` table, so the admin flag lives in its own table keyed by user id:
// a row here means "this user is an admin"; no row means "member". userId refers to user.id.
import { table, text, timestampNow } from "@/db/dialect";

export const roleValues = ["admin", "member"] as const;
export type Role = (typeof roleValues)[number];

export const adminFlags = table("admin_flags", {
  userId: text("user_id").primaryKey(),
  grantedBy: text("granted_by"),
  createdAt: timestampNow("created_at"),
});
