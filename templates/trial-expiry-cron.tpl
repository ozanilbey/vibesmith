// Created by create-claude-app for decision pm.trial=time-trial. See DECISIONS.md.
// Daily job: subscriptions whose trial has ended without turning into a paid subscription are
// moved to the default plan. Stripe handles trials it knows about; this covers trials granted
// locally and acts as the safety net. Schedule it with `authorization: Bearer $CRON_SECRET`.
import { timingSafeEqual } from "node:crypto";
import { and, eq, lte } from "drizzle-orm";
import { db } from "@/db";
import { subscriptions } from "@/db/schema/billing";
import { defaultPlan } from "@/lib/billing/plans";
import { env } from "@/lib/env";

export const dynamic = "force-dynamic";

export async function GET(req: Request): Promise<Response> {
  if (!authorized(req)) return new Response("Unauthorized", { status: 401 });

  const now = new Date();
  const downgraded = await db
    .update(subscriptions)
    .set({ planId: defaultPlan, status: "canceled", updatedAt: now })
    .where(and(eq(subscriptions.status, "trialing"), lte(subscriptions.trialEndsAt, now)))
    .returning({ id: subscriptions.id });

  return Response.json({ ok: true, downgraded: downgraded.length, time: now.toISOString() });
}

function authorized(req: Request): boolean {
  const expected = Buffer.from(`Bearer ${env.CRON_SECRET}`);
  const actual = Buffer.from(req.headers.get("authorization") ?? "");
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}
