// Created by create-claude-app for decision do.observability=sentry. See DECISIONS.md.
// Next.js loads this file once per runtime before any request. Server and edge Sentry init live
// here; the browser init is sentry.client.config.ts. next.config.ts must be wrapped with
// withSentryConfig from @sentry/nextjs for source maps and request instrumentation.
import * as Sentry from "@sentry/nextjs";

export async function register(): Promise<void> {
  // process.env is read directly here on purpose: this file runs before the app's module graph,
  // on both runtimes, and lib/env.ts would validate every server variable on the edge runtime.
  // SENTRY_DSN is still declared in lib/env.ts so .env.example and boot validation know about it.
  if (process.env.NEXT_RUNTIME === "nodejs" || process.env.NEXT_RUNTIME === "edge") {
    Sentry.init({
      dsn: process.env.SENTRY_DSN,
      environment: process.env.NODE_ENV,
      tracesSampleRate: process.env.NODE_ENV === "production" ? 0.1 : 1,
      enabled: Boolean(process.env.SENTRY_DSN),
    });
  }
}

/** Reports errors from server components, route handlers and server actions with request context. */
export const onRequestError = Sentry.captureRequestError;
