// Created by create-claude-app for decision pm.flags=db-flags. See DECISIONS.md.
// Feature flags flipped from the admin UI and read on the server by lib/flags.ts. A flag has a
// global switch plus optional per-subject overrides (a user id or an organisation id).
import { boolean, pgTable, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";

export const featureFlags = pgTable("feature_flags", {
  key: text("key").primaryKey(),
  description: text("description").notNull().default(""),
  enabled: boolean("enabled").notNull().default(false),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const featureFlagOverrides = pgTable(
  "feature_flag_overrides",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    flagKey: text("flag_key")
      .notNull()
      .references(() => featureFlags.key, { onDelete: "cascade" }),
    /** A user id or an organisation id. */
    subjectId: text("subject_id").notNull(),
    enabled: boolean("enabled").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("feature_flag_overrides_flag_subject_idx").on(t.flagKey, t.subjectId)],
);

export type FeatureFlag = typeof featureFlags.$inferSelect;
export type FeatureFlagOverride = typeof featureFlagOverrides.$inferSelect;
