// Created by create-claude-app for decision do.observability. See DECISIONS.md.
// The one logger. JSON lines to stdout, with secrets redacted. console.* is a lint error; use
// log.info({ field: value }, "message") so fields stay searchable. withRequestId() gives a child
// logger that stamps every line with the request id; create one per request at the boundary.
import pino from "pino";

// NODE_ENV is set by Next and is the only direct process.env read allowed outside lib/env.ts.
const isTest = process.env.NODE_ENV === "test";

export const log = pino({
  level: isTest ? "silent" : "info",
  redact: {
    paths: ["req.headers.authorization", "req.headers.cookie", "*.password", "*.token", "*.secret"],
    censor: "[redacted]",
  },
  base: { service: "{{name}}" },
  timestamp: pino.stdTimeFunctions.isoTime,
});

export type Logger = typeof log;

/** A child logger carrying the request id. Pass it down instead of importing `log` in request code. */
export function withRequestId(requestId: string): Logger {
  return log.child({ requestId });
}

/** Read the id a proxy or platform set, or mint one. Call once per request at the boundary. */
export function requestIdFrom(headers: Headers): string {
  return headers.get("x-request-id") ?? headers.get("x-vercel-id") ?? crypto.randomUUID();
}
