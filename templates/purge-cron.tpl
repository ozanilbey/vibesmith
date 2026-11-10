// Created by create-claude-app for decision ad.deletion=soft. See DECISIONS.md.
// Hard-deletes rows soft-deleted more than RETENTION_DAYS ago. Called by a scheduler with
// `authorization: Bearer <CRON_SECRET>`. Register every domain table in purgeableTables; the
// constant is not exported because Next.js allows only route exports from a route file.
import { getTableName, sql } from "drizzle-orm";
import { db } from "@/db";
import { env } from "@/lib/env";
import type { SoftDeletable } from "@/lib/soft-delete";

export const dynamic = "force-dynamic";

const RETENTION_DAYS = 30;

/** Tables with deleted_at that the purge may hard-delete from. Add domain tables here. */
const purgeableTables: SoftDeletable[] = [];

export async function GET(request: Request): Promise<Response> {
  if (request.headers.get("authorization") !== `Bearer ${env.CRON_SECRET}`) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }
  const purged: string[] = [];
  for (const table of purgeableTables) {
    await db.execute(
      sql`delete from ${table} where ${table.deletedAt} < now() - make_interval(days => ${RETENTION_DAYS})`,
    );
    purged.push(getTableName(table));
  }
  return Response.json({
    ok: true,
    retentionDays: RETENTION_DAYS,
    tables: purgeableTables.length,
    purged,
  });
}
