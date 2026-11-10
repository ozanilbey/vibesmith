// Created by create-claude-app for decision pm.pricing=usage. See DECISIONS.md.
// Daily job: sums unreported usage_events per subject and unit, reports each sum to the Stripe
// meter, then stamps the rows as reported. Schedule it (Vercel cron, or curl from a scheduler)
// with the header `authorization: Bearer $CRON_SECRET`.
import { timingSafeEqual } from "node:crypto";
import { eq, inArray, isNull, or } from "drizzle-orm";
import { db } from "@/db";
import { subscriptions, usageEvents } from "@/db/schema/billing";
import { meterEventName } from "@/lib/billing/plans";
import { getStripe } from "@/lib/billing/stripe";
import { env } from "@/lib/env";

export const dynamic = "force-dynamic";

const BATCH = 5000;

export async function GET(req: Request): Promise<Response> {
  if (!authorized(req)) return new Response("Unauthorized", { status: 401 });

  const pending = await db
    .select()
    .from(usageEvents)
    .where(isNull(usageEvents.reportedAt))
    .limit(BATCH);
  const groups = new Map<
    string,
    { subjectId: string; unit: string; total: number; ids: string[] }
  >();
  for (const row of pending) {
    const key = `${row.subjectId}\u0000${row.unit}`;
    const group = groups.get(key) ?? {
      subjectId: row.subjectId,
      unit: row.unit,
      total: 0,
      ids: [],
    };
    group.total += row.amount;
    group.ids.push(row.id);
    groups.set(key, group);
  }

  let reported = 0;
  let skipped = 0;
  for (const group of groups.values()) {
    const [subscription] = await db
      .select({ stripeCustomerId: subscriptions.stripeCustomerId })
      .from(subscriptions)
      .where(
        or(
          eq(subscriptions.organisationId, group.subjectId),
          eq(subscriptions.userId, group.subjectId),
        ),
      )
      .limit(1);
    if (!subscription) {
      skipped += group.ids.length; // No paid subscription: the cap in entitlements already applied; nothing to bill.
      continue;
    }
    // Reporting and stamping are two steps. If the stamp fails the next run reports again, which
    // Stripe treats as new usage: keep this job single-instance and watch its logs.
    await getStripe().billing.meterEvents.create({
      event_name: meterEventName,
      payload: { stripe_customer_id: subscription.stripeCustomerId, value: String(group.total) },
    });
    await db
      .update(usageEvents)
      .set({ reportedAt: new Date() })
      .where(inArray(usageEvents.id, group.ids));
    reported += group.ids.length;
  }

  return Response.json({ ok: true, reported, skipped, remaining: pending.length === BATCH });
}

function authorized(req: Request): boolean {
  const expected = Buffer.from(`Bearer ${env.CRON_SECRET}`);
  const actual = Buffer.from(req.headers.get("authorization") ?? "");
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}
