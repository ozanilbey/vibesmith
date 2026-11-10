// Created by create-claude-app for decision pm.email=resend. See DECISIONS.md.
// All outgoing email goes through send() with a template from emails/. Outside production the
// message is written to stdout as JSON and nothing is sent, so development never emails anyone.
import { render } from "@react-email/components";
import { createElement, type ReactElement } from "react";
import { Resend } from "resend";
import { env } from "@/lib/env";

// NODE_ENV is set by Next itself, not configured, so it is not declared in lib/env.ts.
const isProduction = process.env.NODE_ENV === "production";

let client: Resend | undefined;

function getResend(): Resend {
  client ??= new Resend(env.RESEND_API_KEY);
  return client;
}

export interface SendInput {
  to: string | string[];
  subject: string;
  /** A component from emails/, for example <WelcomeEmail name="..." />. */
  react: ReactElement;
}

export async function send({ to, subject, react }: SendInput): Promise<{ id: string | null }> {
  if (!isProduction) {
    const text = await render(react, { plainText: true });
    process.stdout.write(
      JSON.stringify({
        level: "info",
        msg: "email (not sent outside production)",
        to,
        subject,
        text,
      }) + "\n",
    );
    return { id: null };
  }
  const { data, error } = await getResend().emails.send({
    from: env.EMAIL_FROM,
    to,
    subject,
    react,
  });
  if (error) throw new Error(`Resend refused the email: ${error.message}`);
  return { id: data?.id ?? null };
}

/** Used by the magic-link sign-in flow in lib/auth.ts. Plain by design: the link is the content. */
export async function sendMagicLinkEmail({
  to,
  url,
}: {
  to: string;
  url: string;
}): Promise<{ id: string | null }> {
  return send({
    to,
    subject: "Your sign-in link for {{name}}",
    react: createElement(MagicLinkEmail, { url }),
  });
}

function MagicLinkEmail({ url }: { url: string }): ReactElement {
  return createElement(
    "div",
    { style: { fontFamily: "sans-serif", lineHeight: 1.5 } },
    createElement(
      "p",
      null,
      "Click the link below to sign in to {{name}}. It works once and expires shortly.",
    ),
    createElement("p", null, createElement("a", { href: url }, url)),
    createElement("p", null, "If you did not ask for this, you can ignore this email."),
  );
}
