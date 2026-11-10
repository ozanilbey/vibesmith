// Created by create-claude-app for decision pm.pricing. See DECISIONS.md.
// Stripe calls this with subscription lifecycle events. The signature is verified with the raw
// body, then the subscriptions table is upserted so entitlements read local state, never Stripe.
// Set the subscription's metadata.organisationId or metadata.userId when creating the Checkout
// Session (subscription_data.metadata) so the row can be attached to its owner.
import type Stripe from "stripe";
import { db } from "@/db";
import { subscriptions, type NewSubscription } from "@/db/schema/billing";
import type { SubscriptionStatus } from "@/lib/billing/entitlements";
import { defaultPlan, plans, type PlanId } from "@/lib/billing/plans";
import { getStripe } from "@/lib/billing/stripe";
import { env } from "@/lib/env";

export async function POST(req: Request): Promise<Response> {
  const signature = req.headers.get("stripe-signature");
  if (!signature) return new Response("Missing stripe-signature header", { status: 400 });

  let event: Stripe.Event;
  try {
    event = getStripe().webhooks.constructEvent(
      await req.text(),
      signature,
      env.STRIPE_WEBHOOK_SECRET,
    );
  } catch {
    return new Response("Invalid signature", { status: 400 });
  }

  switch (event.type) {
    case "customer.subscription.created":
    case "customer.subscription.updated":
    case "customer.subscription.deleted":
      await syncSubscription(event.data.object);
      break;
    case "checkout.session.completed": {
      const subscriptionId = event.data.object.subscription;
      if (typeof subscriptionId === "string")
        await syncSubscription(await getStripe().subscriptions.retrieve(subscriptionId));
      break;
    }
    default:
      break; // Unhandled event types are acknowledged so Stripe stops retrying them.
  }
  return Response.json({ received: true });
}

async function syncSubscription(sub: Stripe.Subscription): Promise<void> {
  const item = sub.items.data[0];
  const update: Omit<NewSubscription, "id" | "stripeSubscriptionId" | "createdAt"> = {
    organisationId: sub.metadata.organisationId ?? null,
    userId: sub.metadata.userId ?? null,
    stripeCustomerId: typeof sub.customer === "string" ? sub.customer : sub.customer.id,
    planId: planFromPrice(item?.price.id),
    status: toStatus(sub.status),
    quantity: item?.quantity ?? 1,
    trialEndsAt: fromUnix(sub.trial_end),
    currentPeriodEnd: fromUnix(periodEnd(sub, item)),
    updatedAt: new Date(),
  };
  await db
    .insert(subscriptions)
    .values({ ...update, stripeSubscriptionId: sub.id })
    .onConflictDoUpdate({ target: subscriptions.stripeSubscriptionId, set: update });
}

function planFromPrice(priceId: string | undefined): PlanId {
  const match = Object.values(plans).find(
    (plan) => plan.priceId !== undefined && plan.priceId === priceId,
  );
  return match?.id ?? defaultPlan;
}

function toStatus(status: Stripe.Subscription.Status): SubscriptionStatus {
  switch (status) {
    case "active":
      return "active";
    case "trialing":
      return "trialing";
    case "past_due":
    case "unpaid":
      return "past_due";
    case "canceled":
    case "incomplete_expired":
      return "canceled";
    default:
      return "none"; // incomplete, paused
  }
}

/** Newer Stripe API versions put the billing period on the item; older ones on the subscription. */
function periodEnd(
  sub: Stripe.Subscription,
  item: Stripe.SubscriptionItem | undefined,
): number | null {
  const fromItem = (item as { current_period_end?: number } | undefined)?.current_period_end;
  const fromSub = (sub as unknown as { current_period_end?: number }).current_period_end;
  return fromItem ?? fromSub ?? null;
}

function fromUnix(seconds: number | null | undefined): Date | null {
  return typeof seconds === "number" ? new Date(seconds * 1000) : null;
}
