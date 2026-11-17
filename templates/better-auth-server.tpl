// Created by create-claude-app for decision pe.auth=email-password. See DECISIONS.md.
// Server-side Better Auth instance. Read the current user with getSession() in server code;
// never trust a user id sent by the client. Tables live in db/schema/auth.ts.
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { headers } from "next/headers";
import { db } from "@/db";
import { authProvider } from "@/db/dialect";
import * as authSchema from "@/db/schema/auth";
import { env } from "@/lib/env";

export const auth = betterAuth({
  secret: env.BETTER_AUTH_SECRET,
  baseURL: env.BETTER_AUTH_URL,
  database: drizzleAdapter(db, { provider: authProvider, schema: authSchema }),
  emailAndPassword: { enabled: true },
  // Social providers are added here later; see DECISIONS.md before doing so.
  plugins: [nextCookies()],
});

export type Session = typeof auth.$Infer.Session;

/** The current session, or null. Server components, server actions and route handlers only. */
export async function getSession(): Promise<Session | null> {
  return auth.api.getSession({ headers: await headers() });
}
