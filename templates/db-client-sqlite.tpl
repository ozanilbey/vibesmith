// Created by create-claude-app for decision pe.database=sqlite. See DECISIONS.md.
// The single Drizzle client over a local SQLite file. Import { db } from "@/db" in server code
// only. All access goes through query builders; string-built SQL is forbidden (CLAUDE.md).
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { env } from "@/lib/env";
import * as schema from "./schema";

const file = env.DATABASE_URL.replace(/^file:/, "");
mkdirSync(dirname(file), { recursive: true });

const sqlite = new Database(file);
sqlite.pragma("journal_mode = WAL");
sqlite.pragma("foreign_keys = ON");

export const db = drizzle(sqlite, { schema });

export type Db = typeof db;
