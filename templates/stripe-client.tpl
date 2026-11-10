// Created by create-claude-app for decision pm.pricing. See DECISIONS.md.
// The one Stripe client. Created lazily so importing this module (for types, in tests) never
// needs STRIPE_SECRET_KEY. The API version is the one pinned by the installed SDK.
import Stripe from "stripe";
import { env } from "@/lib/env";

let client: Stripe | undefined;

export function getStripe(): Stripe {
  client ??= new Stripe(env.STRIPE_SECRET_KEY, { appInfo: { name: "{{name}}" } });
  return client;
}
