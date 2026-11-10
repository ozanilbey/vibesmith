// Created by create-claude-app for decision pm.signup (invite or waitlist). See DECISIONS.md.
// Issue and consume single-use invite tokens. The signup action calls consumeInvite() on the
// server and refuses signup when it returns null. There is no environment flag that disables
// this check, by decision.
import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, isNull } from "drizzle-orm";
import { db } from "@/db";
import { invites, type Invite } from "@/db/schema/invites";

const DEFAULT_TTL_HOURS = 72;

export interface CreateInviteInput {
  email: string;
  /** User id of the admin issuing the invite. */
  invitedBy: string;
  ttlHours?: number;
}

export interface CreatedInvite {
  id: string;
  /** The only time the raw token exists. Put it in the invite link; it is not stored. */
  token: string;
  expiresAt: Date;
}

export async function createInvite({
  email,
  invitedBy,
  ttlHours = DEFAULT_TTL_HOURS,
}: CreateInviteInput): Promise<CreatedInvite> {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + ttlHours * 60 * 60 * 1000);
  const [row] = await db
    .insert(invites)
    .values({
      tokenHash: hashToken(token),
      email: email.trim().toLowerCase(),
      invitedBy,
      expiresAt,
    })
    .returning({ id: invites.id });
  return { id: row!.id, token, expiresAt };
}

/**
 * Marks the invite used and returns it, or null when the token is unknown, expired or already
 * used. One UPDATE ... WHERE used_at IS NULL, so two concurrent signups cannot both succeed.
 */
export async function consumeInvite(token: string): Promise<Invite | null> {
  const now = new Date();
  const [row] = await db
    .update(invites)
    .set({ usedAt: now })
    .where(
      and(
        eq(invites.tokenHash, hashToken(token)),
        isNull(invites.usedAt),
        gt(invites.expiresAt, now),
      ),
    )
    .returning();
  return row ?? null;
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}
