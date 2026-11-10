// Created by create-claude-app for decision pe.database. See DECISIONS.md.
// Schema entry point passed to drizzle() for the relational query API (db.query.*). Decisions add
// their own files next to this one (auth.ts, organisations.ts, roles.ts, audit.ts, billing.ts,
// flags.ts, invites.ts, waitlist.ts, moderation.ts, api-keys.ts); each is imported directly by
// the code that needs it, and drizzle-kit picks them all up from ./db/schema/*.ts. Re-export a
// file here once it exists if you want it under db.query, for example:
//   export * from "./auth";
export {};
