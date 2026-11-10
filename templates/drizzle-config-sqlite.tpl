// Created by create-claude-app for decision pe.database=sqlite. See DECISIONS.md.
// drizzle-kit runs outside Next (no lib/env.ts at that point), so this is the one place that
// may read DATABASE_URL from process.env directly. The file: prefix is stripped for drizzle-kit.
import { defineConfig } from "drizzle-kit";

const url = (process.env.DATABASE_URL ?? "file:./data/app.db").replace(/^file:/, "");

export default defineConfig({
  dialect: "sqlite",
  schema: "./db/schema/*.ts",
  out: "./drizzle",
  dbCredentials: { url },
  strict: true,
  verbose: true,
});
