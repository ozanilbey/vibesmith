// Created by create-claude-app for decision pm.pricing=free. See DECISIONS.md.
// The single source of plan limits. No Stripe yet: adding a paid plan is a new entry here plus
// the Stripe wiring (pm.pricing=seat|usage|flat), not a refactor. Limits are read only through
// lib/billing/entitlements.ts.

export type PlanId = "free";

export interface Plan {
  id: PlanId;
  name: string;
  /** Hard caps per countable thing. Use Infinity for "no limit". Keys are the `action` passed to can(). */
  limits: Record<string, number>;
  /** Stripe Price id. Absent on plans that are not billed. */
  priceId?: string;
}

export const plans: Record<PlanId, Plan> = {
  free: {
    id: "free",
    name: "Free",
    // Rename "projects" to the first thing {{name}} counts; keep at least one finite limit here.
    limits: { projects: 3 },
  },
};

/** The plan an account is on when it has no subscription, or when one has lapsed. */
export const defaultPlan: PlanId = "free";
