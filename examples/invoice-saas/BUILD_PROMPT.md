# Build prompt for invoice-saas

Before anything else, read `CLAUDE.md` and `DECISIONS.md` in this repository. They record decisions
that were made deliberately. If a step below seems to require deviating from one, stop and ask
(the `revisit-decision` skill is the way to change one) instead of working around it. Hooks in
`.claude/settings.json` will refuse some deviations outright. Run `npm run check` before declaring any step done.

## Goal

Build the first usable version of: invoicing and expense tracking for small accounting firms and their clients.

## What exists already

- pricing: Per seat, monthly or yearly (answered). Stripe subscriptions with quantity equal to active members, a plans file, an entitlements module that is the only place limits are read, a webhook route, and a test that an over-limit invite is refused server-side.
- trial: A free plan with low limits (answered). A free plan entry in the plans file. Nothing expires.
- signup: Anyone (answered). Public signup page. Rate limited like every auth endpoint.
- analytics: Yes, with product analytics (answered). PostHog behind lib/analytics.ts, identified by an opaque user id, events typed in one file, and a rule banning free-text properties.
- feature flags: Yes, with switches I control (answered). A feature_flags table, lib/flags.ts with isEnabled(flag, context), and an admin page to flip them. Flags are read on the server.
- privacy: Yes (answered). Consent banner gating analytics, account export and deletion endpoints, a retention note in DECISIONS.md, and a test that deletion removes the user's rows.
- email: Yes (answered). Resend behind lib/email.ts with React Email templates, a dev mode that logs instead of sending, and a sender address in env.
- roles: Yes, a few roles such as owner, admin and member (answered). A role enum on membership (or user, for single-user products), lib/authz.ts with authorize(user, action, resource), and a test that each role is refused what it should be refused.
- audit log: Yes (answered). audit_log table, audit() helper that takes actor, action, target and a diff, and a test that every exported server action in app/ writes an audit row.
- admin pages: Built-in admin pages (answered). app/(admin) route group whose layout refuses non-admins on the server, marked noindex, with a users list as the first page. Other answers add pages to it.
- impersonation: Yes, time-limited and audited (answered). An impersonation session with a 30-minute expiry, a persistent banner, an audit row on start and end, billing actions refused while impersonating, and a test for the refusal. Needs the audit log, so it implies it.
- exports: Yes, CSV export of the main entities (answered). lib/export.ts streaming CSV through the tenant scope, rate limited, audited, and a test that an export never contains another tenant's rows.
- moderation: No, content stays private to its owner or team (answered). No moderation tables.
- deletion: Yes, keep it for 30 days (answered). deleted_at on domain tables, a withLive() query helper, a purge job after 30 days, and a check that domain schemas include the column.
- component kit: shadcn/ui, owned in the repo (answered). components.json, the base primitives under components/ui, and a rule that new UI composes those primitives before writing new ones.
- theming: Yes, light and dark, following the system (answered). next-themes provider, semantic colour tokens for both schemes in app/globals.css, and a check that components contain no raw colour values.
- tokens: Yes, a tokens.json that generates the CSS variables (answered). design/tokens.json in W3C design-tokens shape, a script that emits the CSS variables, and a check that the emitted CSS is committed and current.
- typography: One typeface, loaded properly (answered). next/font with one family, exposed as a CSS variable, with a type scale in tokens and a rule against link-tag fonts.
- accessibility: Yes, WCAG AA (answered). eslint-plugin-jsx-a11y in the ESLint config, axe-core in Playwright smoke tests, and a rule that interactive elements are real buttons and links.
- responsive: Yes, phones and desktops (answered). Playwright runs the smoke tests in a phone viewport as well, and a rule to style for the small screen first.
- storybook: Yes, with Storybook (answered). Storybook for Next.js, one story per components/ui primitive, and a check that Storybook builds.
- search: No, it is an app behind a login (answered). Public routes are limited to marketing and auth pages. Everything else is client rendered inside app/(app) with a shared client shell. robots.txt disallows the app.
- sign-in: Email and password, with social sign-in later (answered). Better Auth with the email/password plugin, sessions in Postgres, a users table owned by auth. Protected routes redirect; a test proves it.
- teams: In teams, and data must stay inside the team (answered). organisations and memberships tables, an active organisation in the session, every domain table carries organisation_id, and a test tries to read another tenant's row and must fail. Roles become required.
- database: A deployed service (answered). Drizzle ORM over Postgres, migrations generated and committed, a check that the schema and migrations agree. Local Postgres via docker compose.
- uploads: Yes (answered). S3-compatible storage behind lib/storage.ts, uploads via signed URLs, a zod schema for allowed types and size, and a test that rejects a disallowed type.
- realtime: No, refreshing is fine (answered). Plain request and response. Nothing to run or scale.
- languages: More than one language (answered). next-intl with locale-prefixed routes, messages in messages/<locale>.json, and a lint rule that flags string literals in JSX.
- public API: Yes, a versioned REST API with docs (answered). Handlers under app/api/v1, zod schemas shared with the UI, an OpenAPI document generated at build time, API keys as a first-class credential, and a check that the generated document is valid and committed.
- CI: Yes, on GitHub (answered). .github/workflows/ci.yml runs `npm run check` on push and pull request, with Postgres as a service when the database decision needs it. Branch protection is documented, not automated, because it needs repository admin rights.
- hosting: A managed platform (Vercel) (answered). vercel.json with the framework preset, a health route, environment variables documented for the dashboard. Serverless only: no long-lived processes.
- previews: Yes (answered). A preview job in the CI workflow. Previews point at a shared preview database with migrations applied by the job, never at production.
- migrations: Yes, migrate as part of the deploy (answered). A migrate step runs before the app starts, in CI for managed hosting or as the container entrypoint for Docker. Migrations must be backwards compatible with the previous version for one release. A hook refuses any edit to a migration file that already exists under drizzle/, since an applied migration can never be changed.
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
