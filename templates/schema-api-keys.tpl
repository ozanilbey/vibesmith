// Created by create-claude-app for decision pe.api=rest-openapi. See DECISIONS.md.
// Hashed API keys. The plaintext is never stored; `prefix` lets people recognise a key in a list.
import { index, pgTable, text, timestamp } from "drizzle-orm/pg-core";

export const apiKeys = pgTable(
  "api_keys",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    hash: text("hash").notNull().unique(),
    prefix: text("prefix").notNull(),
    // References user.id (db/schema/auth.ts) and organisations.id (db/schema/organisations.ts)
    // when those exist; kept as text so this file does not depend on them.
    userId: text("user_id").notNull(),
    organisationId: text("organisation_id"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    lastUsedAt: timestamp("last_used_at"),
    expiresAt: timestamp("expires_at"),
    revokedAt: timestamp("revoked_at"),
  },
  (table) => [
    index("api_keys_user").on(table.userId),
    index("api_keys_org").on(table.organisationId),
  ],
);

export type ApiKey = typeof apiKeys.$inferSelect;
