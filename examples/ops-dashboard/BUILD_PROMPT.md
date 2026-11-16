# Build prompt for ops-dashboard

Before anything else, read `CLAUDE.md` and `DECISIONS.md` in this repository. They record decisions
that were made deliberately. If a step below seems to require deviating from one, stop and ask
(the `revisit-decision` skill is the way to change one) instead of working around it. Hooks in
`.claude/settings.json` will refuse some deviations outright. Run `npm run check` before declaring any step done.

## Goal

Build the first usable version of: an internal live dispatch dashboard for a logistics company's operations team.

## What exists already

- pricing: Free, at least for now (answered). No Stripe. A plans file with one free plan still exists so limits have a home, and the entitlements module reads from it. Adding a paid plan later is data plus Stripe wiring, not a refactor.
- signup: Only people I invite (answered). An invites table with single-use tokens, signup requires a valid token, an admin page to issue invites, and a test that signup without a token is refused.
- analytics: No (answered). Nothing is tracked. Server logs remain the only signal.
- feature flags: Yes, with switches I control (answered). A feature_flags table, lib/flags.ts with isEnabled(flag, context), and an admin page to flip them. Flags are read on the server.
- privacy: No, or not yet (answered). No consent flow. Deletion still exists as a helper because it is cheap and inevitable.
- email: No (answered). No provider. Features that need email are not applicable.
- roles: Yes, a few roles such as owner, admin and member (answered). A role enum on membership (or user, for single-user products), lib/authz.ts with authorize(user, action, resource), and a test that each role is refused what it should be refused.
- audit log: Yes (answered). audit_log table, audit() helper that takes actor, action, target and a diff, and a test that every exported server action in app/ writes an audit row.
- admin pages: Built-in admin pages (answered). app/(admin) route group whose layout refuses non-admins on the server, marked noindex, with a users list as the first page. Other answers add pages to it.
- impersonation: No (answered). Support works from the admin users page and the audit log.
- exports: Yes, CSV export of the main entities (answered). lib/export.ts streaming CSV through the tenant scope, rate limited, audited, and a test that an export never contains another tenant's rows.
- moderation: No, content stays private to its owner or team (answered). No moderation tables.
- deletion: No, gone is gone (answered). Plain deletes. Simpler, and unrecoverable.
- component kit: shadcn/ui, owned in the repo (answered). components.json, the base primitives under components/ui, and a rule that new UI composes those primitives before writing new ones.
- theming: One fixed brand look, regardless of preference (answered). Tokens for the brand scheme and a forced color-scheme. Same raw-colour check.
- tokens: No, Tailwind theme config is enough (answered). Tokens are the CSS variables in globals.css, referenced from the Tailwind theme.
- typography: System font stack (answered). No font files. Fastest; least distinctive.
- accessibility: Best effort, no hard target (answered). Lint plugin only, as warnings.
- responsive: Desktop only, it is a work tool (answered). No phone viewport tests. A minimum supported width is recorded.
- storybook: No (answered). Components are reviewed in the app.
- search: No, it is an app behind a login (answered). Public routes are limited to marketing and auth pages. Everything else is client rendered inside app/(app) with a shared client shell. robots.txt disallows the app.
- sign-in: Email and password, with social sign-in later (answered). Better Auth with the email/password plugin, sessions in Postgres, a users table owned by auth. Protected routes redirect; a test proves it.
- teams: Alone, each person has their own account (answered). Domain tables carry user_id. Queries are scoped by the session user. Upgrading to teams later means a migration that introduces organisations and backfills one per user.
- database: A deployed service (answered). Drizzle ORM over Postgres, migrations generated and committed, a check that the schema and migrations agree. Local Postgres via docker compose.
- uploads: No (answered). No storage client. Adding uploads later means answering this question first.
- realtime: Yes, two-way and low latency (answered). A separate WebSocket process, which rules out purely serverless hosting; the hosting question is implied to "docker".
- languages: One language (answered). No i18n library. Strings may be inline. Locale-sensitive formatting still goes through Intl so numbers and dates are right.
- public API: Yes, a versioned REST API with docs (answered). Handlers under app/api/v1, zod schemas shared with the UI, an OpenAPI document generated at build time, API keys as a first-class credential, and a check that the generated document is valid and committed.
- CI: Yes, on GitHub (answered). .github/workflows/ci.yml runs `npm run check` on push and pull request, with Postgres as a service when the database decision needs it. Branch protection is documented, not automated, because it needs repository admin rights.
- hosting: A container I run myself (implied). Multi-stage Dockerfile with Next.js standalone output, compose file for app plus Postgres, a health route, and a check that the image builds.
- previews: No (answered). Review happens locally. Nothing to run.
- migrations: Yes, migrate as part of the deploy (answered). A migrate step runs before the app starts, in CI for managed hosting or as the container entrypoint for Docker. Migrations must be backwards compatible with the previous version for one release. A hook refuses any edit to a migration file that already exists under drizzle/, since an applied migration can never be changed.
- observability: Structured logs only (answered). pino JSON logs and the console ban. Errors are found by reading logs.
- pre-commit: No, CI is enough (answered). Nothing runs locally unless invoked.
- stop check: Yes, but show me the failing check (answered). The same Stop hook runs `npm run check` and prints the failure as a warning in the transcript. The turn ends; a person decides what to do.
- testing: Unit tests only (answered). Vitest only. Answers that would add browser tests record them as advisory instead.
- dependency updates: No (answered). Updates are manual. The audit check still fails on known high vulnerabilities.

## Build this first

1. Define the core data model for the idea in `db/schema/` and generate a migration.
2. Build the main screen the idea needs, using the existing layout and components.
3. Add the primary create and read flows as server actions, with authorization and audit calls where the rules require them.
4. Add tests for each flow under `tests/`, following the patterns the scaffold installed.
5. Make `npm run check` pass.

## Do not

- Add dependencies, change rendering mode, auth, tenancy or billing without revisiting `DECISIONS.md`.
- Weaken or skip a check or hook to make something pass.

## Done when

The main flow works end to end in the browser, every rule in `CLAUDE.md` is respected, and `npm run check` is green.
