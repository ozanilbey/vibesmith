// Created by create-claude-app for decision ad.audit=log. See DECISIONS.md.
// Append-only record of who changed what. Rows are never updated or deleted, and actor_id is not
// a foreign key on purpose: the log must outlive the user. Written only through lib/audit.ts.
import { index, jsonb, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

export const auditLog = pgTable(
  "audit_log",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** Better Auth user.id, or null for system jobs. */
    actorId: text("actor_id"),
    /** Dotted verb such as "project.update" or "impersonation.start". */
    action: text("action").notNull(),
    targetType: text("target_type").notNull(),
    targetId: text("target_id").notNull(),
    /** What changed, for example { before, after } or the input of the action. */
    diff: jsonb("diff").$type<Record<string, unknown>>(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("audit_log_target_idx").on(t.targetType, t.targetId),
    index("audit_log_actor_idx").on(t.actorId, t.createdAt),
  ],
);
