// Created by create-claude-app for decision pe.auth. See DECISIONS.md.
// Better Auth's tables, built through db/dialect.ts for whichever database was chosen. Owned by auth: add profile data in your own tables keyed by
// user.id rather than adding columns here. Regenerate with `npx @better-auth/cli generate` if
// a plugin needs more fields.
import { table, text, boolean, timestamp, timestampNow } from "@/db/dialect";

export const user = table("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").default(false).notNull(),
  image: text("image"),
  createdAt: timestampNow("created_at"),
  updatedAt: timestampNow("updated_at"),
});

export const session = table("session", {
  id: text("id").primaryKey(),
  expiresAt: timestamp("expires_at").notNull(),
  token: text("token").notNull().unique(),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  createdAt: timestampNow("created_at"),
  updatedAt: timestampNow("updated_at"),
});

export const account = table("account", {
  id: text("id").primaryKey(),
  accountId: text("account_id").notNull(),
  providerId: text("provider_id").notNull(),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  accessToken: text("access_token"),
  refreshToken: text("refresh_token"),
  idToken: text("id_token"),
  accessTokenExpiresAt: timestamp("access_token_expires_at"),
  refreshTokenExpiresAt: timestamp("refresh_token_expires_at"),
  scope: text("scope"),
  password: text("password"),
  createdAt: timestampNow("created_at"),
  updatedAt: timestampNow("updated_at"),
});

export const verification = table("verification", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: timestamp("expires_at").notNull(),
  createdAt: timestampNow("created_at"),
  updatedAt: timestampNow("updated_at"),
});
