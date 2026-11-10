// Created by create-claude-app for decision pm.pricing=usage. See DECISIONS.md.
// The single source of plan limits. Usage is metered in `meteredUnit`; every billable action
// writes a usage_events row through lib/billing/usage.ts and the cap for the unit is enforced
// through lib/billing/entitlements.ts before the action runs.

export type PlanId = "free" | "pro";

export interface Plan {
  id: PlanId;
  name: string;
  /** Hard caps per countable thing. Use Infinity for "no limit". Keys are the `action` passed to can(). */
  limits: Record<string, number>;
  /** Stripe Price id. Absent on plans that are not billed. */
  priceId?: string;
}

/** The unit {{name}} meters. Rename to what you actually count ("images", "minutes", "rows"). */
export const meteredUnit = "credits";

/** The Stripe meter event name configured for the metered price. */
export const meterEventName = "credits_used";

export const plans: Record<PlanId, Plan> = {
  free: {
    id: "free",
    name: "Free",
    // The metered unit's cap is included so the free tier has a ceiling.
    limits: { [meteredUnit]: 100, projects: 3 },
  },
  pro: {
    id: "pro",
    name: "Pro",
    // A paid plan still has a cap: it protects against runaway usage, not revenue.
    limits: { [meteredUnit]: 100_000, projects: Infinity },
    // Replace with the metered Price id from the Stripe dashboard.
    priceId: "price_pro_metered",
  },
};

/** The plan an account is on when it has no subscription, or when one has lapsed. */
export const defaultPlan: PlanId = "free";
