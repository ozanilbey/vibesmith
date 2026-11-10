// Created by create-claude-app for decision pm.analytics=posthog. See DECISIONS.md.
// Server-side product analytics behind one track() call. The distinct id is the opaque user id,
// never an email. Events and their properties are typed in lib/analytics-events.ts.
//
// Client side: if you need browser events, add a small "use client" AnalyticsProvider that calls
// posthog-js `init(publicEnv.NEXT_PUBLIC_POSTHOG_KEY, { api_host: publicEnv.NEXT_PUBLIC_POSTHOG_HOST })`
// only after consent (hasConsent() from components/consent-banner.tsx when pm.privacy=gdpr).
// Keep it to page views; product events belong here, on the server, where they cannot be forged.
import { PostHog } from "posthog-node";
import type { EventName, EventProperties } from "@/lib/analytics-events";
import { publicEnv } from "@/lib/env";

let client: PostHog | undefined;

function getClient(): PostHog {
  // flushAt 1 / flushInterval 0: send immediately, which is what serverless functions need.
  client ??= new PostHog(publicEnv.NEXT_PUBLIC_POSTHOG_KEY, {
    host: publicEnv.NEXT_PUBLIC_POSTHOG_HOST,
    flushAt: 1,
    flushInterval: 0,
  });
  return client;
}

/** Properties every event carries. `userId` is the opaque id from the session and doubles as the distinct id. */
export interface TrackContext {
  userId: string;
}

export async function track<E extends EventName>(
  event: E,
  properties: EventProperties<E> & TrackContext,
): Promise<void> {
  const { userId, ...rest } = properties;
  const posthog = getClient();
  posthog.capture({ distinctId: userId, event, properties: rest as Record<string, unknown> });
  await posthog.flush();
}
