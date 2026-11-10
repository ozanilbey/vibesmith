// Created by create-claude-app for decision ad.impersonation=audited. See DECISIONS.md.
// "View as user" for support. Time-boxed (30 minutes, not extendable), signed with the auth
// secret, audited on start and end, and refused for billing and credential actions. The pure
// parts (encode/decode/assert) take their inputs as parameters so they test without a server;
// env, cookies and the database are imported lazily for the same reason.
import { createHmac, timingSafeEqual } from "node:crypto";

export const IMPERSONATION_COOKIE = "impersonate";
export const IMPERSONATION_TTL_MS = 30 * 60 * 1000;
const REFUSED_PREFIXES = ["billing.", "auth."] as const;

export interface ImpersonationContext {
  adminId: string;
  targetUserId: string;
  /** Unix milliseconds. */
  expiresAt: number;
}

export class ImpersonationRefusedError extends Error {
  constructor(public readonly action: string) {
    super(`${action} is refused while impersonating`);
    this.name = "ImpersonationRefusedError";
  }
}

export function isRefusedWhileImpersonating(action: string): boolean {
  return REFUSED_PREFIXES.some((prefix) => action.startsWith(prefix));
}

function sign(payload: string, secret: string): string {
  return createHmac("sha256", secret).update(payload).digest("base64url");
}

export function encodeImpersonation(ctx: ImpersonationContext, secret: string): string {
  const payload = Buffer.from(JSON.stringify(ctx)).toString("base64url");
  return `${payload}.${sign(payload, secret)}`;
}

/** Returns the context when the signature is valid and the session has not expired. */
export function decodeImpersonation(
  value: string | undefined,
  secret: string,
  now = Date.now(),
): ImpersonationContext | null {
  if (!value) return null;
  const dot = value.lastIndexOf(".");
  if (dot < 0) return null;
  const payload = value.slice(0, dot);
  const given = Buffer.from(value.slice(dot + 1));
  const expected = Buffer.from(sign(payload, secret));
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  try {
    const ctx = JSON.parse(
      Buffer.from(payload, "base64url").toString("utf8"),
    ) as Partial<ImpersonationContext>;
    if (
      typeof ctx.adminId !== "string" ||
      typeof ctx.targetUserId !== "string" ||
      typeof ctx.expiresAt !== "number"
    )
      return null;
    if (ctx.expiresAt <= now) return null;
    return { adminId: ctx.adminId, targetUserId: ctx.targetUserId, expiresAt: ctx.expiresAt };
  } catch {
    return null;
  }
}

async function secret(): Promise<string> {
  const { env } = await import("@/lib/env");
  return env.BETTER_AUTH_SECRET;
}

async function cookieIsSecure(): Promise<boolean> {
  const { env } = await import("@/lib/env");
  return env.BETTER_AUTH_URL.startsWith("https://");
}

/** The current impersonation, or null. Server components, actions and route handlers only. */
export async function getImpersonation(): Promise<ImpersonationContext | null> {
  const { cookies } = await import("next/headers");
  const jar = await cookies();
  return decodeImpersonation(jar.get(IMPERSONATION_COOKIE)?.value, await secret());
}

/** Call from a server action that has already passed authorize(admin, "admin.access"). */
export async function startImpersonation(
  adminId: string,
  targetUserId: string,
): Promise<ImpersonationContext> {
  if (adminId === targetUserId) throw new Error("cannot impersonate yourself");
  const ctx: ImpersonationContext = {
    adminId,
    targetUserId,
    expiresAt: Date.now() + IMPERSONATION_TTL_MS,
  };
  const [{ cookies }, { audit }] = await Promise.all([
    import("next/headers"),
    import("@/lib/audit"),
  ]);
  const jar = await cookies();
  jar.set(IMPERSONATION_COOKIE, encodeImpersonation(ctx, await secret()), {
    httpOnly: true,
    sameSite: "lax",
    secure: await cookieIsSecure(),
    path: "/",
    maxAge: IMPERSONATION_TTL_MS / 1000,
  });
  await audit(null, {
    actorId: adminId,
    action: "impersonation.start",
    targetType: "user",
    targetId: targetUserId,
    diff: { expiresAt: ctx.expiresAt },
  });
  return ctx;
}

export async function endImpersonation(): Promise<void> {
  const ctx = await getImpersonation();
  const [{ cookies }, { audit }] = await Promise.all([
    import("next/headers"),
    import("@/lib/audit"),
  ]);
  const jar = await cookies();
  jar.delete(IMPERSONATION_COOKIE);
  if (ctx)
    await audit(null, {
      actorId: ctx.adminId,
      action: "impersonation.end",
      targetType: "user",
      targetId: ctx.targetUserId,
      diff: null,
    });
}

/**
 * Refuses billing.* and auth.* actions while impersonating. Pass `context` explicitly in tests;
 * omit it in app code to read the cookie.
 */
export async function assertNotImpersonating(
  action: string,
  context?: ImpersonationContext | null,
): Promise<void> {
  const ctx = context === undefined ? await getImpersonation() : context;
  if (ctx && isRefusedWhileImpersonating(action)) throw new ImpersonationRefusedError(action);
}
