// Created by create-claude-app for decision pm.analytics=posthog. See DECISIONS.md.
// Every analytics event and its properties, declared once. Properties are ids and enums only:
// no email, no names, no free text, no content. Adding an event here is the only way to send one.
/** Signup / sign-in mechanisms. Extend the union, never pass a raw string. */
export type SignInMethod = "email-password" | "magic-link";

/**
 * Event name -> allowed properties. Every property value must be an opaque id, a member of a
 * small enum, a number or a boolean. If you are tempted to add a string field that is not an id,
 * it does not belong in analytics.
 */
export interface AnalyticsEvents {
  "account.signed_up": { method: SignInMethod };
  "account.signed_in": { method: SignInMethod };
  /** The plan id from lib/billing/plans where pricing exists; an opaque id, never a label. */
  "subscription.started": { planId: string };
  "subscription.canceled": { planId: string };
  "project.created": { projectId: string };
}

export type EventName = keyof AnalyticsEvents;
export type EventProperties<E extends EventName> = AnalyticsEvents[E];
