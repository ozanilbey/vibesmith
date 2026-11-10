// Created by create-claude-app for decision pm.trial=time-trial. See DECISIONS.md.
// An expired trial is treated as the default plan. Pure functions, no database.
import { describe, expect, it } from "vitest";
import {
  can,
  effectivePlan,
  isTrialActive,
  type SubscriptionState,
} from "@/lib/billing/entitlements";
import { defaultPlan, plans, type PlanId } from "@/lib/billing/plans";

const now = new Date("2030-01-15T12:00:00Z");
const yesterday = new Date("2030-01-14T12:00:00Z");
const tomorrow = new Date("2030-01-16T12:00:00Z");
const paid = (Object.keys(plans) as PlanId[]).find((id) => id !== defaultPlan) ?? defaultPlan;

describe("trial expiry", () => {
  it("is active while trialEndsAt is in the future", () => {
    expect(isTrialActive({ planId: paid, status: "trialing", trialEndsAt: tomorrow }, now)).toBe(
      true,
    );
  });

  it("is over once trialEndsAt has passed", () => {
    expect(isTrialActive({ planId: paid, status: "trialing", trialEndsAt: yesterday }, now)).toBe(
      false,
    );
  });

  it("is never active without a trialEndsAt", () => {
    expect(isTrialActive({ planId: paid, status: "trialing" }, now)).toBe(false);
    expect(isTrialActive({ planId: paid, status: "none" }, now)).toBe(false);
  });

  it("an expired trial is entitled to the default plan only", () => {
    const expired: SubscriptionState = { planId: paid, status: "trialing", trialEndsAt: yesterday };
    expect(effectivePlan(expired, now)).toBe(defaultPlan);
    const [action, limit] = Object.entries(plans[defaultPlan].limits).find(([, value]) =>
      Number.isFinite(value),
    )!;
    expect(can(expired, action, limit + 1, now)).toBe(false);
  });

  it("a running trial is entitled to the trial plan", () => {
    expect(effectivePlan({ planId: paid, status: "trialing", trialEndsAt: tomorrow }, now)).toBe(
      paid,
    );
  });
});
