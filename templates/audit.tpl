// Created by create-claude-app for decision ad.audit=log. See DECISIONS.md.
// One line per mutation: await audit(tx, { actorId, action, targetType, targetId, diff }) inside
// the same transaction as the change, so a row is written if and only if the change committed.
// Pass null for tx to write outside a transaction (rare; prefer the transaction).
import { db } from "@/db";
import { auditLog } from "@/db/schema/audit";

/** The db, or the tx handle inside a db.transaction() callback (synchronous on better-sqlite3). */
export type DbExecutor = typeof db | Parameters<Parameters<typeof db.transaction>[0]>[0];

export interface AuditEntry {
  actorId: string | null;
  action: string;
  targetType: string;
  targetId: string;
  diff?: Record<string, unknown> | null;
}

export async function audit(tx: DbExecutor | null, entry: AuditEntry): Promise<void> {
  const run: Pick<typeof db, "insert"> = tx ?? db;
  await run.insert(auditLog).values({
    actorId: entry.actorId,
    action: entry.action,
    targetType: entry.targetType,
    targetId: entry.targetId,
    diff: entry.diff ?? null,
  });
}
