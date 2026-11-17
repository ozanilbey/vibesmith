// Created by create-claude-app for decision ad.audit=log. See DECISIONS.md.
// Append-only record of who changed what. Rows are never updated or deleted, and actor_id is not
// a foreign key on purpose: the log must outlive the user. Written only through lib/audit.ts.
import { table, text, json, timestampNow, id, index } from "@/db/dialect";

export const auditLog = table(
  "audit_log",
  {
    id: id(),
    /** Better Auth user.id, or null for system jobs. */
    actorId: text("actor_id"),
    /** Dotted verb such as "project.update" or "impersonation.start". */
    action: text("action").notNull(),
    targetType: text("target_type").notNull(),
    targetId: text("target_id").notNull(),
    /** What changed, for example { before, after } or the input of the action. */
    diff: json("diff").$type<Record<string, unknown>>(),
    createdAt: timestampNow("created_at"),
  },
  (t) => [
    index("audit_log_target_idx").on(t.targetType, t.targetId),
    index("audit_log_actor_idx").on(t.actorId, t.createdAt),
  ],
);
