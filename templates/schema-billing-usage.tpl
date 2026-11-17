// Created by create-claude-app for decision pm.pricing=usage. See DECISIONS.md.
// Subscriptions synced from Stripe plus the usage_events ledger. Every billable action writes
// one usage_events row through lib/billing/usage.ts; app/api/cron/usage-sync reports unreported
// rows to Stripe and stamps reportedAt. drizzle-kit picks this file up from db/schema/*.ts.
import { table, text, integer, timestamp, timestampNow, id, index } from "@/db/dialect";
import type { SubscriptionStatus } from "@/lib/billing/entitlements";
import type { PlanId } from "@/lib/billing/plans";

export const subscriptions = table(
  "subscriptions",
  {
    id: id(),
    organisationId: text("organisation_id"),
    userId: text("user_id"),
    stripeCustomerId: text("stripe_customer_id").notNull(),
    stripeSubscriptionId: text("stripe_subscription_id").notNull().unique(),
    planId: text("plan_id").$type<PlanId>().notNull(),
    status: text("status").$type<SubscriptionStatus>().notNull(),
    quantity: integer("quantity").notNull().default(1),
    trialEndsAt: timestamp("trial_ends_at"),
    currentPeriodEnd: timestamp("current_period_end"),
    createdAt: timestampNow("created_at"),
    updatedAt: timestampNow("updated_at"),
  },
  (t) => [
    index("subscriptions_organisation_idx").on(t.organisationId),
    index("subscriptions_user_idx").on(t.userId),
  ],
);

export const usageEvents = table(
  "usage_events",
  {
    id: id(),
    /** The organisation id or user id the usage is billed to, matching subscriptions.organisationId / userId. */
    subjectId: text("subject_id").notNull(),
    unit: text("unit").notNull(),
    amount: integer("amount").notNull(),
    occurredAt: timestampNow("occurred_at"),
    /** Null until the usage-sync cron has reported the row to Stripe. */
    reportedAt: timestamp("reported_at"),
  },
  (t) => [
    index("usage_events_subject_idx").on(t.subjectId, t.unit),
    index("usage_events_unreported_idx").on(t.reportedAt),
  ],
);

export type Subscription = typeof subscriptions.$inferSelect;
export type NewSubscription = typeof subscriptions.$inferInsert;
export type UsageEvent = typeof usageEvents.$inferSelect;
