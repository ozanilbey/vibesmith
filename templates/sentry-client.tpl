// Created by create-claude-app for decision do.observability=sentry. See DECISIONS.md.
// Browser-side Sentry. Loaded by the Sentry Next.js SDK, outside the app, so it reads process.env
// directly: the DSN must be public (NEXT_PUBLIC_) to reach the browser at all. Declare
// NEXT_PUBLIC_SENTRY_DSN in lib/env.ts when you set it so .env.example stays complete.
// On Next 15.3+ with Turbopack the SDK expects this file as instrumentation-client.ts: rename it,
// content unchanged.
import * as Sentry from "@sentry/nextjs";

Sentry.init({
  dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
  environment: process.env.NODE_ENV,
  tracesSampleRate: process.env.NODE_ENV === "production" ? 0.1 : 1,
  // Session replay records user screens; leave it off until the privacy decision allows it.
  replaysSessionSampleRate: 0,
  replaysOnErrorSampleRate: 0,
  enabled: Boolean(process.env.NEXT_PUBLIC_SENTRY_DSN),
});

/** Connects client-side navigations to traces; required export when this file is instrumentation-client.ts. */
export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
