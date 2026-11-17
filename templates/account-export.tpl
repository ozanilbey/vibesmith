// Created by create-claude-app for decision pm.privacy=gdpr. See DECISIONS.md.
// GET /account/export returns every row we hold about the signed-in user as a JSON download,
// reading the same table list that deletion uses so the two cannot disagree.
import { sql } from "drizzle-orm";
import { rows } from "@/db/dialect";
import { personalDataTables } from "@/lib/account-deletion";
import { getSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET(): Promise<Response> {
  const session = await getSession();
  if (!session) return new Response("Unauthorized", { status: 401 });
  const userId = session.user.id;

  const tables: Record<string, unknown[]> = {};
  for (const { table, column } of personalDataTables) {
    tables[table] = await rows(
      sql`select * from ${sql.identifier(table)} where ${sql.identifier(column)} = ${userId}`,
    );
  }

  const body = JSON.stringify({ exportedAt: new Date().toISOString(), userId, tables }, null, 2);
  return new Response(body, {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "content-disposition": `attachment; filename="account-export-${new Date().toISOString().slice(0, 10)}.json"`,
      "cache-control": "no-store",
    },
  });
}

