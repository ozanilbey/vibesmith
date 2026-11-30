// Created by create-claude-app for decision pm.signup=waitlist. See DECISIONS.md.
// Public, server-rendered waitlist form for {{name}} ({{idea}}). The server action lives in this file, validates with
// lib/validate.ts and inserts; duplicates are ignored so the form never reveals who is on it.
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/db";
import { waitlist } from "@/db/schema/waitlist";
import { parse } from "@/lib/validate";

const joinSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  note: z.string().trim().max(500).optional(),
});

async function joinWaitlist(formData: FormData): Promise<void> {
  "use server";
  const input = parse(joinSchema, {
    email: formData.get("email"),
    note: formData.get("note") || undefined,
  });
  await db
    .insert(waitlist)
    .values({ email: input.email, note: input.note ?? null })
    .onConflictDoNothing();
  redirect("/waitlist?joined=1");
}

export const metadata = { title: "Join the waitlist" };

export default async function WaitlistPage({
  searchParams,
}: {
  searchParams: Promise<{ joined?: string }>;
}) {
  const { joined } = await searchParams;
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-6 p-6">
      <h1 className="text-2xl font-semibold">{{name}}</h1>
      {joined ? (
        <p role="status">You are on the list. We will email you when your invite is ready.</p>
      ) : (
        <form action={joinWaitlist} className="flex flex-col gap-4">
          <p>Leave your email and we will let you in as soon as there is room.</p>
          <label htmlFor="waitlist-email" className="flex flex-col gap-1">
            <span>Email</span>
            <input
              id="waitlist-email"
              name="email"
              type="email"
              required
              autoComplete="email"
              className="rounded border px-3 py-2"
            />
          </label>
          <label htmlFor="waitlist-note" className="flex flex-col gap-1">
            <span>What would you use it for? (optional)</span>
            <textarea id="waitlist-note" name="note" maxLength={500} rows={3} className="rounded border px-3 py-2" />
          </label>
          <button type="submit" className="rounded bg-black px-4 py-2 text-white">
            Join the waitlist
          </button>
        </form>
      )}
    </main>
  );
}
