<!-- Model-written build prompt, generated 2026-11-16 by sending the same prompt the CLI builds to claude -p over stdin.
     The CLI's own BUILD_PROMPT.md in this folder is the offline template because the adapter's call fails; see REVIEW.md. -->

# Build prompt: ops-dashboard MVP

## Goal

Build the first usable version of an internal live dispatch dashboard on which a logistics operations user sees their delivery jobs and drivers on one screen, assigns jobs, and moves them through their statuses. Changes must appear on every open dashboard session without a refresh, whether they come from the UI or from an external system calling the API.

## What exists already

The scaffold is generated and the decisions are recorded in `DECISIONS.md`. The rules are in `CLAUDE.md`; read both before writing code and follow them rather than this summary where they are more specific.

- **Stack:** Next.js with Drizzle over Postgres (local Postgres through docker compose), shipped as a container you run yourself, with a health route.
- **Access:** Better Auth with email and password. Signup is invite-only with single-use tokens issued from an admin page. There is no email provider, so an invite is a link the admin copies and passes on.
- **Permissions:** owner, admin and member roles go through `authorize()` in `lib/authz.ts`. Every mutation writes an audit row through `audit()` in the same transaction.
- **Data scope:** tenancy is single-user. Every domain table carries `user_id` and every query goes through `withOwner()` from `lib/tenant.ts`.
- **Realtime:** a separate WebSocket process in `server/ws.ts`, authenticated with the same session as HTTP.
- **Public API:** versioned REST under `app/api/v1`, with zod schemas shared with the UI, a generated and committed OpenAPI document, and API keys through `lib/api-keys.ts`.
- **Admin:** built-in pages under `app/(admin)` with a users list, invites and feature flags (`lib/flags.ts`, database-backed).
- **Exports and deletion:** CSV export goes through `lib/export.ts`. Deletes are permanent.
- **Plan:** free only, no Stripe. Limits still live in the plans file and are read through `lib/billing/entitlements.ts`.
- **UI:** shadcn/ui primitives in `components/ui`, one fixed brand scheme from CSS-variable tokens, and the system font stack. It is desktop only with a 1024px minimum width, in one language, and the app is client-rendered under `app/(app)`, not indexed.
- **Operations:** pino structured logs through `lib/log.ts`, GitHub Actions running `npm run check`, migrations applied on deploy, and Vitest unit tests only.
- **Not present:** analytics, uploads, impersonation, moderation, Storybook, preview deploys and pre-commit hooks.

## Build this first

1. **Establish the baseline.**
   - Read `CLAUDE.md` and `DECISIONS.md`, and look at how the scaffold lays out schema, server actions, tests and the `app/(app)` shell.
   - Start local Postgres and run `npm run check`.
   - *Verify:* you know which checks pass before you change anything, and any pre-existing failure is reported rather than hidden.

2. **Add the domain schema.**
   - In `db/schema`, add `drivers` (name, phone, vehicle label, availability: `available` | `on_job` | `off_duty`).
   - Add `jobs` (reference, pickup address, drop-off address, pickup window, priority, status, nullable `driver_id`, timestamps). Job status is one of `unassigned`, `assigned`, `en_route`, `delivered`, `failed` or `cancelled`.
   - Both tables carry `user_id`. Generate the migration with `npm run db:generate` in the same commit.
   - List `drivers` in `lib/account-deletion.ts`, because it holds personal data.
   - *Verify:* `check:migrations` passes, and `tests/tenancy` has a case proving that one user cannot read another user's jobs or drivers.

3. **Write the dispatch rules as pure logic.**
   - Create a small module (for example `lib/dispatch/`) holding the allowed status transitions and the assignment rules.
   - A job is assigned only to an `available` driver of the same owner.
   - `delivered`, `failed` and `cancelled` are terminal.
   - Unassigning a job returns the driver to `available`.
   - Put the zod schemas for job and driver input in `lib/validate.ts` so the UI and the API share them.
   - *Verify:* Vitest tests cover every allowed and every refused transition.

4. **Add permissions, then server actions.**
   - Add the actions to the permission table in `lib/authz.ts`, with tests in `tests/authz`, before any UI exists:
     - `job.create`, `job.assign`, `job.updateStatus` and `job.cancel` for all roles.
     - `job.delete`, `driver.manage` and `dispatch.export` for admin and owner only.
   - Implement the server actions. Each one calls `authorize()` first, parses its input, goes through `withOwner()`, and calls `audit()` in the same transaction.
   - Add a limit on active jobs per account to the free plan in the plans file, and enforce it through `lib/billing/entitlements.ts` in the create action.
   - *Verify:* `check:authz`, `check:audit` and `check:billing` pass, including a test that an over-limit job creation is refused.

5. **Publish changes over the WebSocket.**
   - After a job or driver mutation commits, publish a typed event (`job.created`, `job.updated`, `job.deleted`, `driver.updated`) through `server/ws.ts`.
   - Deliver each event only to sockets whose session belongs to the owning user.
   - Gate live updates behind a `dispatch.live` flag from `lib/flags.ts`. With the flag off the board still works with a manual refresh.
   - Confirm that the WebSocket process is in the compose file and the container setup, and add it if it is missing.
   - *Verify:* unit tests show that an unauthenticated socket is refused, that a `user_id` in the payload is ignored, and that an event never reaches another user's socket.

6. **Build the dispatch board at `app/(app)/dispatch`.**
   - Build it from `components/ui` primitives as a client-rendered screen.
   - Show one column per active status (`unassigned`, `assigned`, `en_route`) and a collapsed list of jobs closed today.
   - Add a side panel listing drivers with their availability.
   - Provide a create-job dialog, an assign-driver control on each job, status-advance buttons, and cancel. Delete asks for confirmation.
   - Apply incoming socket events to the board state through a reducer kept outside the components, and show a visible "live" or "reconnecting" indicator.
   - Format times with `Intl`.
   - Below 1024px, show a short notice that the tool is desktop only.
   - *Verify:* the reducer has unit tests for each event type. With two browser windows signed in as the same user, a change in one appears in the other without a refresh.

7. **Expose the public API.**
   - Under `app/api/v1`, add `GET /jobs`, `POST /jobs`, `GET /jobs/{id}`, `PATCH /jobs/{id}/status`, `POST /jobs/{id}/assign` and `GET /drivers`.
   - Authenticate with API keys through `lib/api-keys.ts`, and register each endpoint in `app/api/v1/openapi.ts` with the shared zod schemas.
   - The handlers reuse the logic, authorization, audit and event publishing from steps 3 to 5, so an API write appears live on the board.
   - *Verify:* `check:openapi` passes with the regenerated `public/openapi.json` committed. Unit tests show that a request without a valid key is refused and that a key only reaches its owner's rows.

8. **Add CSV export.**
   - Add jobs and drivers exports through `lib/export.ts`, behind `dispatch.export`, with an export control on the board for roles that hold the permission.
   - *Verify:* `check:export` passes, including the test that an export never contains another user's rows and that it writes an audit row.

9. **Report the shared-board question.**
   - The single-user tenancy decision means each account sees only its own jobs and drivers. An operations team may expect one board shared by every dispatcher.
   - Do not widen the scope yourself. Build to the decision, and say in your final summary that a shared board needs the `revisit-decision` skill run on `pe.tenancy`.
   - *Verify:* the summary names this question, and no query bypasses `withOwner()`.

## Do not

- Do not share jobs or drivers across accounts, add an organisation or team table, or query outside `withOwner()`. That is a tenancy change and goes through `revisit-decision`.
- Do not replace the WebSocket with polling or server-sent events as the live mechanism, and do not trust a user id from a socket payload or a request body.
- Do not send email, add an email provider, or open signup. Invites remain single-use links issued from the admin page.
- Do not add Stripe, paid plans, analytics, third-party scripts, file uploads (including proof-of-delivery photos or CSV import), impersonation or soft deletes.
- Do not add phone or tablet layouts, a dark mode, web fonts, an i18n library, Storybook, raw colour values or arbitrary Tailwind values.
- Do not add new browser tests. Keep logic out of components and cover it with Vitest.
- Do not add a dependency without recording the reason in `DECISIONS.md`. That includes map, drag-and-drop and state libraries.
- Do not edit an existing file under `drizzle/`, weaken any check or hook, or use `console.*`.

## Done when

- `npm run check` exits clean, with every `check:*` script passing and none skipped, weakened or removed.
- New tests exist for the dispatch transitions, the board reducer, the new permissions, tenancy on `jobs` and `drivers`, socket authentication and event scoping, API-key access, the active-jobs limit and the exports.
- The migration for `drivers` and `jobs` and the regenerated `public/openapi.json` are committed.
- With `docker compose up`, an invited user can sign in, create a driver and a job, assign the job, and advance it to `delivered`. A second window on the same account, and a job created through `POST /api/v1/jobs` with an API key, both update the board live. Each of those mutations appears in the audit log.
- Your final summary lists what was built, any check that was failing before you started, and the open tenancy question from step 9.
