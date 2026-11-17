// Created by create-claude-app for decision pm.flags=db-flags. See DECISIONS.md.
// Feature flags flipped from the admin UI and read on the server by lib/flags.ts. A flag has a
// global switch plus optional per-subject overrides (a user id or an organisation id).
import { table, text, boolean, timestampNow, id, uniqueIndex } from "@/db/dialect";

export const featureFlags = table("feature_flags", {
  key: text("key").primaryKey(),
  description: text("description").notNull().default(""),
  enabled: boolean("enabled").notNull().default(false),
  updatedAt: timestampNow("updated_at"),
});

export const featureFlagOverrides = table(
  "feature_flag_overrides",
  {
    id: id(),
    flagKey: text("flag_key")
      .notNull()
      .references(() => featureFlags.key, { onDelete: "cascade" }),
    /** A user id or an organisation id. */
    subjectId: text("subject_id").notNull(),
    enabled: boolean("enabled").notNull(),
    createdAt: timestampNow("created_at"),
  },
  (t) => [uniqueIndex("feature_flag_overrides_flag_subject_idx").on(t.flagKey, t.subjectId)],
);

export type FeatureFlag = typeof featureFlags.$inferSelect;
export type FeatureFlagOverride = typeof featureFlagOverrides.$inferSelect;
