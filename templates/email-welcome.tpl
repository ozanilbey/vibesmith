// Created by create-claude-app for decision pm.email=resend. See DECISIONS.md.
// The welcome email for {{name}} ({{idea}}), as a React Email component. Send it with send({ react: <WelcomeEmail /> })
// from lib/email.ts. Preview locally with `npx react-email dev` if you add that tool.
import {
  Body,
  Button,
  Container,
  Head,
  Heading,
  Html,
  Preview,
  Text,
} from "@react-email/components";

export interface WelcomeEmailProps {
  /** First name or display name; shown as-is, so keep it to what the user gave us. */
  name: string;
  /** Absolute URL into the app. */
  url: string;
}

export default function WelcomeEmail({ name, url }: WelcomeEmailProps) {
  return (
    <Html lang="en">
      <Head />
      <Preview>Welcome to {{name}}</Preview>
      <Body style={{ fontFamily: "sans-serif", backgroundColor: "#ffffff", color: "#111111" }}>
        <Container style={{ padding: "24px" }}>
          <Heading as="h1" style={{ fontSize: "20px" }}>
            Welcome, {name}
          </Heading>
          <Text>Thanks for signing up.</Text>
          <Text>You are all set. Pick up where you left off:</Text>
          <Button
            href={url}
            style={{
              backgroundColor: "#111111",
              color: "#ffffff",
              padding: "10px 16px",
              borderRadius: "6px",
            }}
          >
            Open {{name}}
          </Button>
        </Container>
      </Body>
    </Html>
  );
}

WelcomeEmail.PreviewProps = {
  name: "Ada",
  url: "http://localhost:3000",
} satisfies WelcomeEmailProps;
