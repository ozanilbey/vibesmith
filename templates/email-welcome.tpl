// Created by create-claude-app for decision pm.email=resend. See DECISIONS.md.
// The welcome email for {{name}} ({{idea}}), as a React component. Send it with
// send({ react: <WelcomeEmail /> }) from lib/email.ts, which renders it with @react-email/render.
// Plain elements with inline styles on purpose: email clients ignore stylesheets, and the
// @react-email/components package pins the render package to an exact version that other
// packages' peer ranges outgrow. Add it if you need its table-based layout primitives.

export interface WelcomeEmailProps {
  /** First name or display name; shown as-is, so keep it to what the user gave us. */
  name: string;
  /** Absolute URL into the app. */
  url: string;
}

const body = { fontFamily: "sans-serif", backgroundColor: "#ffffff", color: "#111111", margin: 0 } as const;
const container = { padding: "24px", maxWidth: "560px" } as const;
const heading = { fontSize: "20px", margin: "0 0 16px" } as const;
const paragraph = { fontSize: "14px", lineHeight: "24px", margin: "0 0 16px" } as const;
const button = {
  display: "inline-block",
  backgroundColor: "#111111",
  color: "#ffffff",
  padding: "10px 16px",
  borderRadius: "6px",
  textDecoration: "none",
} as const;

export default function WelcomeEmail({ name, url }: WelcomeEmailProps) {
  return (
    // No head element: email clients ignore it, and Next's lint (which runs on emails/ too) warns on a raw one.
    <html lang="en">
      <body style={body}>
        <div style={container}>
          <h1 style={heading}>Welcome, {name}</h1>
          <p style={paragraph}>Thanks for signing up.</p>
          <p style={paragraph}>You are all set. Pick up where you left off:</p>
          <a href={url} style={button}>
            Open {{name}}
          </a>
        </div>
      </body>
    </html>
  );
}

WelcomeEmail.PreviewProps = {
  name: "Ada",
  url: "http://localhost:3000",
} satisfies WelcomeEmailProps;
