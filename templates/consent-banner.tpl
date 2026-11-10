// Created by create-claude-app for decision pm.privacy=gdpr. See DECISIONS.md.
// Consent before non-essential scripts. Stores `consent=granted|denied` in a cookie for a year;
// nothing optional (analytics, embeds) may load until hasConsent() is true. Render it once in
// the root layout. Server code reads the same cookie with cookies().get(CONSENT_COOKIE).
"use client";

import { useSyncExternalStore } from "react";

export const CONSENT_COOKIE = "consent";
export type Consent = "granted" | "denied";

const ONE_YEAR_SECONDS = 60 * 60 * 24 * 365;

/** The stored choice, or undefined when the visitor has not answered yet. Client only. */
export function getConsent(): Consent | undefined {
  if (typeof document === "undefined") return undefined;
  const match = document.cookie.split("; ").find((part) => part.startsWith(`${CONSENT_COOKIE}=`));
  const value = match?.slice(CONSENT_COOKIE.length + 1);
  return value === "granted" || value === "denied" ? value : undefined;
}

/** True only after an explicit "granted". Undecided counts as no. */
export function hasConsent(): boolean {
  return getConsent() === "granted";
}

export function setConsent(value: Consent): void {
  const secure =
    typeof location !== "undefined" && location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${CONSENT_COOKIE}=${value}; Path=/; Max-Age=${ONE_YEAR_SECONDS}; SameSite=Lax${secure}`;
  for (const listener of listeners) listener();
}

// A tiny external store: the banner re-renders when the choice changes without setState in an
// effect, and the server snapshot keeps the first client render identical to the server's.
const listeners = new Set<() => void>();
function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
const readChoice = (): Consent | "undecided" => getConsent() ?? "undecided";
const serverChoice = (): "pending" => "pending";

export function ConsentBanner() {
  const choice = useSyncExternalStore(subscribe, readChoice, serverChoice);
  if (choice !== "undecided") return null;

  return (
    <div
      role="dialog"
      aria-live="polite"
      aria-label="Cookie consent"
      className="fixed inset-x-4 bottom-4 z-50 mx-auto max-w-xl rounded-lg border border-border bg-background p-4 text-sm text-foreground shadow-lg"
    >
      <p>
        {{name}} uses essential cookies to sign you in. With your consent it also measures how the
        product is used. You can change your choice at any time from your account page.
      </p>
      <div className="mt-3 flex gap-2">
        <button
          type="button"
          onClick={() => setConsent("denied")}
          className="rounded border border-border px-3 py-1.5"
        >
          Essential only
        </button>
        <button
          type="button"
          onClick={() => setConsent("granted")}
          className="rounded bg-primary px-3 py-1.5 text-primary-foreground"
        >
          Allow analytics
        </button>
      </div>
    </div>
  );
}
