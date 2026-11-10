// Created by create-claude-app for decision pm.pricing=usage. See DECISIONS.md.
// The single record() helper every billable action calls, inside the same transaction as the
// action itself. Usage that is not recorded is revenue lost; usage recorded twice is a refund.
import { db } from "@/db";
import { usageEvents } from "@/db/schema/billing";

/** `db` itself or the `tx` handed to a db.transaction() callback. */
export type DbExecutor = typeof db | Parameters<Parameters<typeof db.transaction>[0]>[0];

export interface RecordUsageInput {
  /** The organisation id or user id that is billed, matching subscriptions.organisationId / userId. */
  subjectId: string;
  /** The metered unit, normally `meteredUnit` from lib/billing/plans.ts. */
  unit: string;
  /** Positive integer. */
  amount: number;
  /** Pass the transaction the action runs in so usage and effect commit or roll back together. */
  tx?: DbExecutor;
  occurredAt?: Date;
}

export async function record({
  subjectId,
  unit,
  amount,
  tx,
  occurredAt,
}: RecordUsageInput): Promise<void> {
  if (!Number.isInteger(amount) || amount <= 0)
    throw new Error(`Usage amount must be a positive integer, got ${amount}`);
  await (tx ?? db)
    .insert(usageEvents)
    .values({ subjectId, unit, amount, occurredAt: occurredAt ?? new Date() });
}
