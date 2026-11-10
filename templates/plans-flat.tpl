// Created by create-claude-app for decision pm.pricing=flat. See DECISIONS.md.
// The single source of plan limits. One flat subscription: the only question entitlements
// answer is paid or unpaid, expressed as limits so the test and the helpers stay the same
// whichever pricing model is chosen later.

export type PlanId = "free" | "paid";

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
    limits: { projects: 1 },
  },
  paid: {
    id: "paid",
    name: "Paid",
    limits: { projects: Infinity },
    // Replace with the Price id from the Stripe dashboard.
    priceId: "price_flat_monthly",
  },
};

/** The plan an account is on when it has no subscription, or when one has lapsed. */
export const defaultPlan: PlanId = "free";
