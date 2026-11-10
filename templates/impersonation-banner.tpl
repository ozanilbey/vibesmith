// Created by create-claude-app for decision ad.impersonation=audited. See DECISIONS.md.
// Persistent banner shown while an admin views the product as another user. Render it from the
// app layout when getImpersonation() returns a context, and pass a server action that calls
// endImpersonation() (server actions cannot be defined in a client component).
"use client";

import { useEffect, useState } from "react";

interface ImpersonationBannerProps {
  /** Who is being impersonated, as shown to the admin (name or email). */
  targetLabel: string;
  /** Unix milliseconds when the impersonation expires. */
  expiresAt: number;
  /** A server action that calls endImpersonation() and redirects. */
  endAction: () => Promise<void>;
}

function minutesLeft(expiresAt: number, now: number): number {
  return Math.max(0, Math.ceil((expiresAt - now) / 60_000));
}

export function ImpersonationBanner({
  targetLabel,
  expiresAt,
  endAction,
}: ImpersonationBannerProps) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);
  const minutes = minutesLeft(expiresAt, now);

  return (
    <div
      role="status"
      className="flex items-center justify-between gap-4 border-b border-border bg-destructive px-4 py-2 text-sm text-destructive-foreground"
    >
      <p>
        Viewing as <strong>{targetLabel}</strong>.{" "}
        {minutes === 0 ? "This session has expired." : `Ends in ${minutes} min.`} Billing and
        credential changes are disabled.
      </p>
      <form action={endAction}>
        <button
          type="submit"
          className="rounded-md border border-destructive-foreground/40 px-3 py-1 font-medium hover:bg-destructive-foreground/10"
        >
          Stop impersonating
        </button>
      </form>
    </div>
  );
}
