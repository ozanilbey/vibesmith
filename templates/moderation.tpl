// Created by create-claude-app for decision ad.moderation=queue. See DECISIONS.md.
// Report, review, hide and ban. Public content queries add visibleOnly(table) to their where
// clause; banning a user deletes every Better Auth session so they are signed out immediately.
// Callers authorize() first (moderators need "admin.access") and audit() in the same transaction.
import { and, eq, isNull, sql } from "drizzle-orm";
import type { AnyPgColumn, PgTable } from "drizzle-orm/pg-core";
import { db } from "@/db";
import { session } from "@/db/schema/auth";
import { bans, reports, type ReportStatus } from "@/db/schema/moderation";

/** Any table with an id and the conventional `hidden` column. */
export type Moderated = PgTable & { id: AnyPgColumn; hidden: AnyPgColumn };

export function visibleOnly(table: Moderated) {
  return eq(table.hidden, false);
}

export async function report(input: {
  reporterId: string;
  targetType: string;
  targetId: string;
  reason: string;
}) {
  const [row] = await db.insert(reports).values(input).returning();
  return row;
}

export async function openReports(limit = 100) {
  return db
    .select()
    .from(reports)
    .where(eq(reports.status, "open"))
    .orderBy(reports.createdAt)
    .limit(limit);
}

export async function resolveReport(
  id: string,
  status: Exclude<ReportStatus, "open">,
  actorId: string,
) {
  await db
    .update(reports)
    .set({ status, resolvedBy: actorId, resolvedAt: new Date() })
    .where(eq(reports.id, id));
}

/** Hides one row of a moderated table from public reads. Reversible with unhide(). */
export async function hide(table: Moderated, id: string) {
  await db.execute(
    sql`update ${table} set ${sql.identifier(table.hidden.name)} = true where ${table.id} = ${id}`,
  );
}

export async function unhide(table: Moderated, id: string) {
  await db.execute(
    sql`update ${table} set ${sql.identifier(table.hidden.name)} = false where ${table.id} = ${id}`,
  );
}

/** Records the ban and revokes every session of the user. */
export async function ban(userId: string, reason: string, actorId: string) {
  await db.transaction(async (tx) => {
    await tx.insert(bans).values({ userId, bannedBy: actorId, reason });
    await tx.delete(session).where(eq(session.userId, userId));
  });
}

export async function liftBan(userId: string) {
  await db
    .update(bans)
    .set({ liftedAt: new Date() })
    .where(and(eq(bans.userId, userId), isNull(bans.liftedAt)));
}

export async function isBanned(userId: string): Promise<boolean> {
  const rows = await db
    .select({ id: bans.id })
    .from(bans)
    .where(and(eq(bans.userId, userId), isNull(bans.liftedAt)))
    .limit(1);
  return rows.length > 0;
}
