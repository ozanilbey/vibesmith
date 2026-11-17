// Created by create-claude-app for decision pm.pricing (seat or flat). See DECISIONS.md.
// One row per Stripe subscription, kept in sync by app/api/webhooks/stripe/route.ts. Exactly one
// of organisationId / userId is set, depending on the tenancy decision. drizzle-kit picks this file
// up from db/schema/*.ts; re-export it from db/schema/index.ts only if you want db.query access.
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
    /** Seats on per-seat pricing; 1 otherwise. */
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

export type Subscription = typeof subscriptions.$inferSelect;
export type NewSubscription = typeof subscriptions.$inferInsert;
