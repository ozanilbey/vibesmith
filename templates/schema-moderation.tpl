// Created by create-claude-app for decision ad.moderation=queue. See DECISIONS.md.
// Reports against user-generated content and bans. Convention: every moderated entity table has a
// `hidden` boolean column (default false) and public reads filter it with visibleOnly() from
// lib/moderation.ts. Ids refer to Better Auth user.id; no foreign keys so the record outlives them.
import { boolean, index, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

export const reportStatusValues = ["open", "dismissed", "actioned"] as const;
export type ReportStatus = (typeof reportStatusValues)[number];

export const reports = pgTable(
  "reports",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    reporterId: text("reporter_id").notNull(),
    /** The moderated entity, for example "post". */
    targetType: text("target_type").notNull(),
    targetId: text("target_id").notNull(),
    reason: text("reason").notNull(),
    status: text("status").$type<ReportStatus>().notNull().default("open"),
    resolvedBy: text("resolved_by"),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("reports_status_idx").on(t.status, t.createdAt),
    index("reports_target_idx").on(t.targetType, t.targetId),
  ],
);

export const bans = pgTable(
  "bans",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id").notNull(),
    bannedBy: text("banned_by").notNull(),
    reason: text("reason").notNull(),
    /** Set to lift the ban; a user is banned while any row has lifted_at null. */
    liftedAt: timestamp("lifted_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("bans_user_idx").on(t.userId)],
);

/** Spread into a moderated entity's columns: `...moderatedColumns()`. */
export function moderatedColumns() {
  return { hidden: boolean("hidden").notNull().default(false) };
}
