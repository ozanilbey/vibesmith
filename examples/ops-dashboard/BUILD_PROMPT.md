# Build prompt for ops-dashboard

Before anything else, read `CLAUDE.md` and `DECISIONS.md` in this repository. They record decisions
that were made deliberately. If a step below seems to require deviating from one, stop and ask
(the `revisit-decision` skill is the way to change one) instead of working around it. Hooks in
`.claude/settings.json` will refuse some deviations outright. Run `npm run check` before declaring any step done.

## Goal

Build the first working version of an internal live dispatch dashboard on which a logistics operations team creates delivery jobs, assigns them to drivers and watches status changes arrive without refreshing. The MVP is one dispatch board with jobs and drivers, kept live over WebSocket, with a versioned REST API so other systems can push status updates into it.

## What exists already

The scaffold is generated from `DECISIONS.md`. Read it and `CLAUDE.md` before writing code; the rules there apply to every step below and are not repeated here.

- **Stack:** Next.js, with Drizzle over Postgres (local via docker compose). Migrations are generated, committed and applied on deploy.
- **Sign-in and signup:** Better Auth with email and password. Signup is invite-only with single-use tokens. No email provider exists, so an invite reaches a person as a link an admin copies by hand.
- **Roles:** owner, admin and member, enforced through `authorize()` in `lib/authz.ts`.
- **Ownership:** single-user tenancy. Every domain table carries `user_id` and every query goes through `withOwner()` in `lib/tenant.ts`.
- **Audit and deletion:** `audit()` in `lib/audit.ts` runs in the same transaction as each mutation. Deletes are hard deletes.
- **Admin:** the `app/(admin)` route group is gated on the server and noindex, with a users list as its first page. Database-backed feature flags are read through `lib/flags.ts`.
- **Product surface:** `app/(app)` is client rendered behind login. It uses shadcn/ui primitives in `components/ui`, one fixed brand scheme with tokens in `app/globals.css`, the system font stack, and is desktop only with a 1024px minimum width.
- **Realtime:** a separate WebSocket process in `server/ws.ts`, authenticated with the same session as HTTP.
- **Public API:** handlers live under `app/api/v1` and are registered in `app/api/v1/openapi.ts` from shared zod schemas. They authenticate with API keys through `lib/api-keys.ts`, and `public/openapi.json` is generated and committed.
- **Exports and limits:** CSV export goes through `lib/export.ts`. Pricing is free, with one plan whose limits are read through `lib/billing/entitlements.ts`.
- **Operations:** the app ships as a Docker container with a compose file, a health route and pino structured logs through `lib/log.ts`. GitHub Actions runs `npm run check`.
- **Testing:** Vitest only. A Stop hook runs the checks and warns on failure.
- **Ruled out:** analytics, email, uploads, i18n, Storybook, impersonation, moderation, PR previews, pre-commit hooks and browser tests.

## Build this first

1. **Add the domain schema.**
   - In `db/schema`, add `drivers` (name, phone, vehicle label, status: `available`, `on_job`, `off_duty`) and `jobs` (reference, pickup address, drop-off address, scheduled window, status, nullable `driver_id`, notes). Job statuses are `unassigned`, `assigned`, `en_route`, `delivered` and `failed`.
   - Both tables carry `user_id`.
   - Generate the migration with `npm run db:generate` and list `drivers` in `lib/account-deletion.ts`, because it holds personal data.
   - *Verify:* `check:migrations` passes, and a test in `tests/tenancy` proves one user's queries never return another user's jobs or drivers.

2. **Write the dispatch rules as pure functions.**
   - Create `lib/dispatch/` with the allowed job status transitions (for example `unassigned → assigned → en_route → delivered | failed`, and unassigning back to `unassigned`).
   - Encode two rules: a job can only be assigned to an `available` driver, and assigning or completing a job updates the driver's status.
   - Add zod schemas for job and driver input to `lib/validate.ts`, to be shared by the UI and the API.
   - *Verify:* Vitest tests cover every legal transition and refuse every illegal one.

3. **Add permissions, then server actions.**
   - Register `job.create`, `job.update`, `job.assign`, `job.setStatus`, `job.delete`, `driver.create`, `driver.update`, `driver.delete` and `export.run` in the permission table in `lib/authz.ts`, with tests in `tests/authz`, before any UI.
   - Implement the matching server actions. Each parses input, calls `authorize()`, scopes through `withOwner()` and writes `audit()` with a diff in the same transaction.
   - *Verify:* `check:authz` and `check:audit-log` pass, with every new action enumerated by the audit test.

4. **Build the dispatch board at `app/(app)/dispatch`.**
   - Lay it out as a client-rendered board with one column per job status and a driver panel showing each driver's status and current job.
   - Add a dialog to create a job, a control to assign or reassign a driver, and status actions on each job card.
   - Deleting a job or driver requires a confirmation dialog.
   - Compose it from `components/ui` primitives, format times with `Intl`, and show a notice below 1024px that the tool is desktop only.
   - Keep board state logic (grouping, sorting, applying an update) in plain functions under `lib/dispatch/`.
   - *Verify:* unit tests cover the board state functions, and a manual run shows a job moving from unassigned to delivered.

5. **Make the board live.**
   - After each committed job or driver mutation, publish a typed event (`job.created`, `job.updated`, `job.deleted`, `driver.updated`) through `server/ws.ts`.
   - Deliver events only to sockets whose session user owns the row.
   - On the client, apply events through the same board state functions and refetch the board on reconnect.
   - Ship this behind a `live-board` flag from `lib/flags.ts`. With the flag off, the board still works with manual refresh.
   - *Verify:* unit tests show the event router never delivers an event to a different user's socket and rejects an unauthenticated connection. With two browser windows on the same account, a change in one appears in the other without a refresh.

6. **Expose the v1 API.**
   - Add `GET` and `POST /api/v1/jobs`, `GET` and `PATCH /api/v1/jobs/{id}` (including status and assignment), and `GET /api/v1/drivers`.
   - Authenticate with API keys through `lib/api-keys.ts`, reuse the zod schemas and dispatch rules from step 2, and register each endpoint in `app/api/v1/openapi.ts`.
   - API mutations authorize, audit and publish the same realtime events as the server actions.
   - *Verify:* handler tests cover a missing key, another user's job id and an illegal transition. `check:openapi` passes with `public/openapi.json` regenerated and committed. A `PATCH` from `curl` moves a card on the open board.

7. **Add CSV export for jobs and drivers.**
   - Put export buttons on the board that stream through `lib/export.ts`. Do not write a separate query.
   - *Verify:* `check:export` passes, including a test that an export contains only the session user's rows and writes an audit row.

8. **Complete the admin pages the team needs on day one.**
   - Under `app/(admin)`, confirm or build an invites page that issues a single-use token and shows a copyable signup link.
   - Confirm or build a flags page that can flip `live-board`.
   - Add a read-only audit log page, filterable by actor and target.
   - *Verify:* unit tests cover invite token issue and single-use redemption. Signing up with a copied link works once and is refused the second time.

9. **Make the container setup run the whole product.**
   - Update the Dockerfile and compose file so the app, the WebSocket process and Postgres start together.
   - Migrations run at the entrypoint before the app starts, and the health route reports ready.
   - *Verify:* `docker compose up` on a clean checkout gives a working, live board, and `check:image` passes.

## Do not

- **Do not share jobs or drivers across accounts.** Tenancy is single-user and every query goes through `withOwner()`. If the operations team needs one shared board across several dispatcher accounts, stop and use the `revisit-decision` skill on `pe.tenancy` rather than loosening the scope.
- **Do not send email.** That includes invite emails and password-reset emails; no provider exists.
- **Do not add billing or tracking.** No Stripe, paid plans, analytics, tracking scripts or consent banner.
- **Do not add Playwright or any browser test.** Keep logic out of components and cover it with Vitest.
- **Do not build out-of-scope UI.** No phone layouts, dark mode, light/dark toggle, web fonts, Storybook or i18n library.
- **Do not accept uploads.** No proof-of-delivery photos or documents, and no multipart bodies.
- **Do not add soft deletes, impersonation or moderation.**
- **Do not replace the WebSocket process** with polling or server-sent events, and do not target serverless hosting.
- **Do not edit an existing file under `drizzle/`,** and do not weaken a check or hook to get a green run.

## Done when

- `npm run check` passes in full with no check skipped or weakened. The Stop hook only warns, so a red check at the end of a turn is the next task, not a finish line. `check:image` needs a running Docker daemon.
- Every step above has its verification met, and the tests it names exist and pass.
- A clean `docker compose up` supports this walkthrough:
  1. An admin issues an invite and a new user signs up with the link.
  2. The user creates a driver and a job, then assigns the job.
  3. An API call with an API key moves the job to `en_route`, and the card moves on the open board without a refresh.
  4. The job is marked delivered.
  5. The CSV export contains the job.
  6. The audit log shows every one of those changes.
- `DECISIONS.md` records the reason for any dependency added along the way, and no recorded decision has been worked around.
