// Created by create-claude-app for decision pm.pricing. See DECISIONS.md.
// The only place plan limits are read. Call assertWithinLimit() in the server action or route
// handler that performs the action, before it runs. The UI may hide a button; it never decides.
import { defaultPlan, plans, type PlanId } from "@/lib/billing/plans";

export type SubscriptionStatus = "active" | "trialing" | "past_due" | "canceled" | "none";

/** What entitlements need to know about an account. Built from the subscriptions table or, for accounts without one, `{ planId: defaultPlan, status: "none" }`. */
export interface SubscriptionState {
  planId: PlanId;
  status: SubscriptionStatus;
  trialEndsAt?: Date;
}

export class LimitExceededError extends Error {
  constructor(
    public readonly action: string,
    public readonly limit: number,
    public readonly usage: number,
    public readonly planId: PlanId,
  ) {
    super(`Plan "${planId}" allows ${limit} ${action}; this would make it ${usage}.`);
    this.name = "LimitExceededError";
  }
}

/** Trial state is derived from the date, never stored as a flag. False when there is no trial. */
export function isTrialActive(state: SubscriptionState, now: Date = new Date()): boolean {
  return state.trialEndsAt !== undefined && state.trialEndsAt.getTime() > now.getTime();
}

/** The plan whose limits apply right now. Lapsed subscriptions and expired trials fall back to defaultPlan. */
export function effectivePlan(state: SubscriptionState, now: Date = new Date()): PlanId {
  if (state.status === "active" || state.status === "past_due") return state.planId;
  if (state.status === "canceled") return defaultPlan;
  if (isTrialActive(state, now)) return state.planId;
  return defaultPlan;
}

/** The limit for `action` on the effective plan. An action no plan lists is 0: refused until it is added to every plan. */
export function limitFor(state: SubscriptionState, action: string, now: Date = new Date()): number {
  return plans[effectivePlan(state, now)].limits[action] ?? 0;
}

/**
 * Whether the account may perform `action`. `usage` is the value the counter would have after
 * the action completes: for "one more project" pass currentProjects + 1.
 */
export function can(
  state: SubscriptionState,
  action: string,
  usage: number,
  now: Date = new Date(),
): boolean {
  return usage <= limitFor(state, action, now);
}

/** Same as can(), but throws LimitExceededError so the caller cannot forget to check the result. */
export function assertWithinLimit(
  state: SubscriptionState,
  action: string,
  usage: number,
  now: Date = new Date(),
): void {
  if (!can(state, action, usage, now))
    throw new LimitExceededError(
      action,
      limitFor(state, action, now),
      usage,
      effectivePlan(state, now),
    );
}
