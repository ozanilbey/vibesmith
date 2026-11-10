// Created by create-claude-app for decision pe.database=postgres. See DECISIONS.md.
// drizzle-kit runs outside Next (no lib/env.ts at that point), so this is the one place that
// may read DATABASE_URL from process.env directly.
import { defineConfig } from "drizzle-kit";

export default defineConfig({
  dialect: "postgresql",
  schema: "./db/schema/*.ts",
  out: "./drizzle",
  dbCredentials: { url: process.env.DATABASE_URL ?? "postgres://app:app@localhost:5432/app" },
  strict: true,
  verbose: true,
});
