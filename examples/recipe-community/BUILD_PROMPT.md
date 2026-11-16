# Build prompt for recipe-community

Before anything else, read `CLAUDE.md` and `DECISIONS.md` in this repository. They record decisions
that were made deliberately. If a step below seems to require deviating from one, stop and ask
(the `revisit-decision` skill is the way to change one) instead of working around it. Hooks in
`.claude/settings.json` will refuse some deviations outright. Run `npm run check` before declaring any step done.

## Goal

Build the first usable version of: a community site where home cooks publish recipes and others save and rate them.

## What exists already

- pricing: Free, at least for now (answered). No Stripe. A plans file with one free plan still exists so limits have a home, and the entitlements module reads from it. Adding a paid plan later is data plus Stripe wiring, not a refactor.
- signup: Anyone (answered). Public signup page. Rate limited like every auth endpoint.
- analytics: Yes, with product analytics (answered). PostHog behind lib/analytics.ts, identified by an opaque user id, events typed in one file, and a rule banning free-text properties.
- feature flags: No, everything ships to everyone (answered). No flags. Incomplete work stays on a branch.
- privacy: Yes (answered). Consent banner gating analytics, account export and deletion endpoints, a retention note in DECISIONS.md, and a test that deletion removes the user's rows.
- email: Yes (answered). Resend behind lib/email.ts with React Email templates, a dev mode that logs instead of sending, and a sender address in env.
- roles: No, just me as admin and everyone else equal (answered). An is_admin flag on users and the same authorize() helper with two answers. Upgrading to roles later is a migration, not a rewrite, because every mutation already calls it.
- audit log: No (answered). No audit table. Recorded as a known gap; cannot be backfilled later.
- admin pages: Built-in admin pages (answered). app/(admin) route group whose layout refuses non-admins on the server, marked noindex, with a users list as the first page. Other answers add pages to it.
- impersonation: No (answered). Support works from the admin users page and the audit log.
- exports: No (answered). No export helper.
- moderation: Yes, with a report-and-review flow (answered). reports table, report() action, a hidden flag on moderated entities, an admin queue page, and a ban that revokes sessions.
- deletion: Yes, keep it for 30 days (answered). deleted_at on domain tables, a withLive() query helper, a purge job after 30 days, and a check that domain schemas include the column.
- component kit: shadcn/ui, owned in the repo (answered). components.json, the base primitives under components/ui, and a rule that new UI composes those primitives before writing new ones.
- theming: Yes, light and dark, following the system (answered). next-themes provider, semantic colour tokens for both schemes in app/globals.css, and a check that components contain no raw colour values.
- tokens: No, Tailwind theme config is enough (answered). Tokens are the CSS variables in globals.css, referenced from the Tailwind theme.
- typography: One typeface, loaded properly (answered). next/font with one family, exposed as a CSS variable, with a type scale in tokens and a rule against link-tag fonts.
- accessibility: Yes, WCAG AA (answered). eslint-plugin-jsx-a11y in the ESLint config, axe-core in Playwright smoke tests, and a rule that interactive elements are real buttons and links.
- responsive: Yes, phones and desktops (answered). Playwright runs the smoke tests in a phone viewport as well, and a rule to style for the small screen first.
- storybook: No (answered). Components are reviewed in the app.
- search: Yes, public pages must be indexable (answered). Public routes live in app/(public) and are server components. A hook refuses any edit that adds "use client" there; a check renders each public route without JavaScript and fails if the main content is missing.
- sign-in: Email magic links, no passwords (answered). Better Auth with the magic-link plugin. Requires a transactional email provider; the product-management email question is implied to "resend".
- teams: Alone, each person has their own account (answered). Domain tables carry user_id. Queries are scoped by the session user. Upgrading to teams later means a migration that introduces organisations and backfills one per user.
- database: A deployed service (answered). Drizzle ORM over Postgres, migrations generated and committed, a check that the schema and migrations agree. Local Postgres via docker compose.
- uploads: Yes (answered). S3-compatible storage behind lib/storage.ts, uploads via signed URLs, a zod schema for allowed types and size, and a test that rejects a disallowed type.
- realtime: No, refreshing is fine (answered). Plain request and response. Nothing to run or scale.
- languages: More than one language (answered). next-intl with locale-prefixed routes, messages in messages/<locale>.json, and a lint rule that flags string literals in JSX.
- public API: No, the UI is the only client (answered). Server actions for mutations, route handlers only for webhooks and auth. No versioning.
- CI: Yes, on GitHub (answered). .github/workflows/ci.yml runs `npm run check` on push and pull request, with Postgres as a service when the database decision needs it. Branch protection is documented, not automated, because it needs repository admin rights.
- hosting: A managed platform (Vercel) (answered). vercel.json with the framework preset, a health route, environment variables documented for the dashboard. Serverless only: no long-lived processes.
- previews: No (answered). Review happens locally. Nothing to run.
- migrations: No, I will run migrations myself (answered). Migrations run via `npm run db:migrate` by a person. Documented in DECISIONS.md.
- observability: Structured logs only (answered). pino JSON logs and the console ban. Errors are found by reading logs.
- pre-commit: No, CI is enough (answered). Nothing runs locally unless invoked.
- stop check: Yes, but show me the failing check (answered). The same Stop hook runs `npm run check` and prints the failure as a warning in the transcript. The turn ends; a person decides what to do.
- testing: Unit tests only (answered). Vitest only. Answers that would add browser tests record them as advisory instead.
- dependency updates: Yes, with GitHub's built-in bot (answered). .github/dependabot.yml with weekly npm and actions updates.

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
