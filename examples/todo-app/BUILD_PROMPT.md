# Build prompt for todo-app

Before anything else, read `CLAUDE.md` and `DECISIONS.md` in this repository. They record decisions
that were made deliberately. If a step below seems to require deviating from one, stop and ask
(the `revisit-decision` skill is the way to change one) instead of working around it. Hooks in
`.claude/settings.json` will refuse some deviations outright. Run `npm run check` before declaring any step done.

## Goal

Build the first usable version of: a personal todo app I run on my laptop.

## What exists already

- analytics: No (answered). Nothing is tracked. Server logs remain the only signal.
- feature flags: No, everything ships to everyone (answered). No flags. Incomplete work stays on a branch.
- email: No (answered). No provider. Features that need email are not applicable.
- deletion: Yes, keep it for 30 days (answered). deleted_at on domain tables, a withLive() query helper, a purge job after 30 days, and a check that domain schemas include the column.
- component kit: Plain HTML and Tailwind (answered). No kit. Accessibility lint carries more weight.
- theming: Yes, light and dark, following the system (answered). next-themes provider, semantic colour tokens for both schemes in app/globals.css, and a check that components contain no raw colour values.
- tokens: No, Tailwind theme config is enough (answered). Tokens are the CSS variables in globals.css, referenced from the Tailwind theme.
- typography: System font stack (answered). No font files. Fastest; least distinctive.
- accessibility: Best effort, no hard target (answered). Lint plugin only, as warnings.
- responsive: Desktop only, it is a work tool (answered). No phone viewport tests. A minimum supported width is recorded.
- storybook: No (answered). Components are reviewed in the app.
- search: No, it is an app behind a login (answered). Public routes are limited to marketing and auth pages. Everything else is client rendered inside app/(app) with a shared client shell. robots.txt disallows the app.
- sign-in: No accounts, it is a public tool (answered). No auth tables, no sessions. Anything that later needs identity must come back to this decision. Tenancy and administration questions become not applicable.
- database: A local tool on one machine (answered). Drizzle over SQLite in a local file. Not deployable as is; the hosting question is implied to "none".
- uploads: No (answered). No storage client. Adding uploads later means answering this question first.
- realtime: No, refreshing is fine (answered). Plain request and response. Nothing to run or scale.
- languages: One language (answered). No i18n library. Strings may be inline. Locale-sensitive formatting still goes through Intl so numbers and dates are right.
- public API: No, the UI is the only client (answered). Server actions for mutations, route handlers only for webhooks and auth. No versioning.
- CI: No, I will run checks locally (answered). Checks exist as npm scripts only. Nothing enforces them before merge.
- hosting: Not decided yet (implied). No hosting files. The health route still exists so a target can be added later without touching the app.
- observability: Nothing yet (answered). No logger. Recorded as a known gap.
- pre-commit: No, CI is enough (answered). Nothing runs locally unless invoked.
- stop check: No, keep working until the checks pass (answered). A Stop hook runs `npm run check` and refuses to end the turn while it fails, feeding the output back to the agent. Slow checks make every turn end slower; that is the price.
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
