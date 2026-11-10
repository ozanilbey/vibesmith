// Created by create-claude-app for decision pm.pricing=seat. See DECISIONS.md.
// The single source of plan limits. The Stripe subscription quantity equals the number of
// active members, so `members` is the limit that matters most; it is enforced by the invite
// action through lib/billing/entitlements.ts, never by the UI.

export type PlanId = "free" | "team";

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
    limits: { projects: 3, members: 1 },
  },
  team: {
    id: "team",
    name: "Team",
    limits: { projects: Infinity, members: 50 },
    // Replace with the per-seat Price id from the Stripe dashboard. Test and live mode have
    // different ids; read it from lib/env.ts if you need both.
    priceId: "price_team_per_seat",
  },
};

/** The plan an account is on when it has no subscription, or when one has lapsed. */
export const defaultPlan: PlanId = "free";
