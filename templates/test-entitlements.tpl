// Created by create-claude-app for decision pm.pricing. See DECISIONS.md.
// Proves the server refuses an over-limit action and allows an in-limit one, using plain
// objects for subscription state. No database, no Stripe. Works with every plans.ts variant
// because it reads the first finite limit of the default plan instead of naming one.
import { describe, expect, it } from "vitest";
import {
  assertWithinLimit,
  can,
  LimitExceededError,
  type SubscriptionState,
} from "@/lib/billing/entitlements";
import { defaultPlan, plans } from "@/lib/billing/plans";

const [action, limit] =
  Object.entries(plans[defaultPlan].limits).find(([, value]) => Number.isFinite(value)) ?? [];

const free: SubscriptionState = { planId: defaultPlan, status: "none" };

describe("entitlements", () => {
  it("the default plan has at least one finite limit to enforce", () => {
    expect(action).toBeDefined();
    expect(limit).toBeDefined();
  });

  it("allows an action that stays within the limit", () => {
    expect(can(free, action!, limit!)).toBe(true);
    expect(() => assertWithinLimit(free, action!, limit!)).not.toThrow();
  });

  it("refuses an action that would exceed the limit", () => {
    expect(can(free, action!, limit! + 1)).toBe(false);
    expect(() => assertWithinLimit(free, action!, limit! + 1)).toThrow(LimitExceededError);
  });

  it("refuses an action no plan declares", () => {
    expect(can(free, "something-undeclared", 1)).toBe(false);
  });

  it("falls back to the default plan when a paid subscription has lapsed", () => {
    const paid = Object.values(plans).find(
      (plan) => plan.id !== defaultPlan && (plan.limits[action!] ?? 0) > limit!,
    );
    if (!paid) return; // single-plan variant: nothing to fall back from
    const active: SubscriptionState = { planId: paid.id, status: "active" };
    const canceled: SubscriptionState = { planId: paid.id, status: "canceled" };
    expect(can(active, action!, limit! + 1)).toBe(true);
    expect(can(canceled, action!, limit! + 1)).toBe(false);
  });
});
