// Created by create-claude-app for decision pe.auth=magic-link. See DECISIONS.md.
// Server-side Better Auth instance with passwordless magic links. The email itself is sent by
// sendMagicLinkEmail in lib/email.ts (pm.email). Read the current user with getSession() in
// server code; never trust a user id sent by the client.
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { magicLink } from "better-auth/plugins";
import { headers } from "next/headers";
import { db } from "@/db";
import { authProvider } from "@/db/dialect";
import * as authSchema from "@/db/schema/auth";
import { sendMagicLinkEmail } from "@/lib/email";
import { env } from "@/lib/env";

export const auth = betterAuth({
  secret: env.BETTER_AUTH_SECRET,
  baseURL: env.BETTER_AUTH_URL,
  database: drizzleAdapter(db, { provider: authProvider, schema: authSchema }),
  emailAndPassword: { enabled: false },
  plugins: [
    magicLink({
      expiresIn: 60 * 15,
      sendMagicLink: async ({ email, url }) => {
        await sendMagicLinkEmail({ to: email, url });
      },
    }),
    nextCookies(),
  ],
});

export type Session = typeof auth.$Infer.Session;

/** The current session, or null. Server components, server actions and route handlers only. */
export async function getSession(): Promise<Session | null> {
  return auth.api.getSession({ headers: await headers() });
}
