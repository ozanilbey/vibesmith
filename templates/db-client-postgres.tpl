// Created by create-claude-app for decision pe.database=postgres. See DECISIONS.md.
// The single Drizzle client. Import { db } from "@/db" in server code only. All access goes
// through query builders; string-built SQL is forbidden (CLAUDE.md).
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { env } from "@/lib/env";
import * as schema from "./schema";

const client = postgres(env.DATABASE_URL, { max: 10, prepare: false });

export const db = drizzle(client, { schema });

export type Db = typeof db;
