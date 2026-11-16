# Build prompt for clinic-booking

Before anything else, read `CLAUDE.md` and `DECISIONS.md` in this repository. They record decisions
that were made deliberately. If a step below seems to require deviating from one, stop and ask
(the `revisit-decision` skill is the way to change one) instead of working around it. Hooks in
`.claude/settings.json` will refuse some deviations outright. Run `npm run check` before declaring any step done.

## Goal

Build the first usable version of: appointment booking for a physiotherapy clinic with three therapists and a receptionist.

## What exists already

- pricing: One flat subscription (answered). Stripe subscription with a single price, the plans file, entitlements for a paid/unpaid split, webhook route and test.
- trial: A time-limited trial of the paid plan (answered). trial_ends_at on the subscription, Stripe trial period on checkout, a daily job that downgrades expired trials, and a test that an expired trial is treated as free.
- signup: Only people I invite (answered). An invites table with single-use tokens, signup requires a valid token, an admin page to issue invites, and a test that signup without a token is refused.
- analytics: No (answered). Nothing is tracked. Server logs remain the only signal.
- feature flags: No, everything ships to everyone (answered). No flags. Incomplete work stays on a branch.
- privacy: Yes (answered). Consent banner gating analytics, account export and deletion endpoints, a retention note in DECISIONS.md, and a test that deletion removes the user's rows.
- email: Yes (answered). Resend behind lib/email.ts with React Email templates, a dev mode that logs instead of sending, and a sender address in env.
- roles: Yes, fine-grained permissions per action (answered). Roles plus a permissions table so customers can define their own roles. More schema, same authorize() entry point, same test shape.
- audit log: Yes (answered). audit_log table, audit() helper that takes actor, action, target and a diff, and a test that every exported server action in app/ writes an audit row.
- admin pages: Built-in admin pages (answered). app/(admin) route group whose layout refuses non-admins on the server, marked noindex, with a users list as the first page. Other answers add pages to it.
- impersonation: No (answered). Support works from the admin users page and the audit log.
- exports: Yes, CSV export of the main entities (answered). lib/export.ts streaming CSV through the tenant scope, rate limited, audited, and a test that an export never contains another tenant's rows.
- moderation: No, content stays private to its owner or team (answered). No moderation tables.
- deletion: Yes, keep it for 30 days (answered). deleted_at on domain tables, a withLive() query helper, a purge job after 30 days, and a check that domain schemas include the column.
- component kit: Headless primitives, my own styling (answered). Radix primitives with Tailwind, no prebuilt styles. More work, full control.
- theming: Light only (answered). Tokens for one scheme. Dark mode later is a second block of variables.
- tokens: No, Tailwind theme config is enough (answered). Tokens are the CSS variables in globals.css, referenced from the Tailwind theme.
- typography: System font stack (answered). No font files. Fastest; least distinctive.
- accessibility: Yes, WCAG AA (answered). eslint-plugin-jsx-a11y in the ESLint config, axe-core in Playwright smoke tests, and a rule that interactive elements are real buttons and links.
- responsive: Yes, phones and desktops (answered). Playwright runs the smoke tests in a phone viewport as well, and a rule to style for the small screen first.
- storybook: No (answered). Components are reviewed in the app.
- search: Yes, public pages must be indexable (answered). Public routes live in app/(public) and are server components. A hook refuses any edit that adds "use client" there; a check renders each public route without JavaScript and fails if the main content is missing.
- sign-in: Email and password, with social sign-in later (answered). Better Auth with the email/password plugin, sessions in Postgres, a users table owned by auth. Protected routes redirect; a test proves it.
- teams: In teams, and data must stay inside the team (answered). organisations and memberships tables, an active organisation in the session, every domain table carries organisation_id, and a test tries to read another tenant's row and must fail. Roles become required.
- database: A deployed service (answered). Drizzle ORM over Postgres, migrations generated and committed, a check that the schema and migrations agree. Local Postgres via docker compose.
- uploads: No (answered). No storage client. Adding uploads later means answering this question first.
- realtime: Yes, one-way updates from the server are enough (answered). A server-sent events route under app/api/events with a small subscribe helper. Works on serverless hosts with streaming.
- languages: One language (answered). No i18n library. Strings may be inline. Locale-sensitive formatting still goes through Intl so numbers and dates are right.
- public API: No, the UI is the only client (answered). Server actions for mutations, route handlers only for webhooks and auth. No versioning.
- CI: Yes, on GitHub (answered). .github/workflows/ci.yml runs `npm run check` on push and pull request, with Postgres as a service when the database decision needs it. Branch protection is documented, not automated, because it needs repository admin rights.
- hosting: A container I run myself (answered). Multi-stage Dockerfile with Next.js standalone output, compose file for app plus Postgres, a health route, and a check that the image builds.
- previews: No (answered). Review happens locally. Nothing to run.
- migrations: No, I will run migrations myself (answered). Migrations run via `npm run db:migrate` by a person. Documented in DECISIONS.md.
- observability: Error tracking plus structured logs (answered). Sentry for errors and traces, pino for JSON logs, a lint rule banning console.*, and a request id on every log line.
- pre-commit: Yes, fast checks before every commit (answered). husky plus lint-staged running the checks marked precommit or both on staged files. Full checks still run in CI. A Claude Code hook refuses `git commit --no-verify`, so the agent cannot bypass it; a person still can.
- stop check: No, keep working until the checks pass (answered). A Stop hook runs `npm run check` and refuses to end the turn while it fails, feeding the output back to the agent. Slow checks make every turn end slower; that is the price.
- testing: Unit tests plus browser tests of the main flows (answered). A smoke test and an e2e check in CI. Playwright itself is in the base so that other answers can add browser tests under tests/ whatever this answer is.
- dependency updates: Yes, grouped weekly (answered). renovate.json with weekly grouping, security updates immediately.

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
