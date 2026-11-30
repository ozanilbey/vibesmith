// Created by create-claude-app for decision ad.audit=none. See DECISIONS.md.
// No audit log by decision. This module keeps the audit() call shape so the features that record
// what they do (impersonation, exports) compile and run; it writes nothing. Where another answer
// implied the log, DECISIONS.md records the conflict. Revisit ad.audit before the first business
// customer: swapping this file for the logging one is the whole change.

/** Kept for call-site compatibility; nothing is executed. */
export type DbExecutor = unknown;

export interface AuditEntry {
  actorId: string | null;
  action: string;
  targetType: string;
  targetId: string;
  diff?: Record<string, unknown> | null;
}

export async function audit(tx: DbExecutor | null, entry: AuditEntry): Promise<void> {
  void tx;
  void entry;
}
