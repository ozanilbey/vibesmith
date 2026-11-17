# Build prompt for ops-dashboard

Before anything else, read `CLAUDE.md` and `DECISIONS.md` in this repository. They record decisions
that were made deliberately. If a step below seems to require deviating from one, stop and ask
(the `revisit-decision` skill is the way to change one) instead of working around it. Hooks in
`.claude/settings.json` will refuse some deviations outright. Run `npm run check` before declaring any step done.

## Goal

Build the first usable version of an internal live dispatch dashboard: a dispatcher signs in, sees their jobs and drivers on one board, assigns drivers and moves jobs through their statuses, and sees changes arrive without refreshing. The MVP is finished when that loop works end to end through the UI, the WebSocket process and the versioned REST API, with every gate in `npm run check` green.

## What exists already

The scaffold is generated and its decisions are recorded in `DECISIONS.md`; the rules that follow from them are in `CLAUDE.md`. Read both before writing code and follow them rather than this summary where they are more specific.

- **Stack:** Next.js with Drizzle over Postgres (local via docker compose), migrations generated and committed, applied on deploy by the container entrypoint.
- **Hosting:** a self-run Docker container with standalone output, a health route, and a separate WebSocket process (`server/ws.ts`).
- **Auth and signup:** Better Auth with email and password, sessions in Postgres. Signup is invite-only with single-use tokens. There is no email provider, so nothing in the product can send mail.
- **Ownership:** single-account tenancy. Every domain table carries `user_id` and every query goes through `withOwner()` from `lib/tenant.ts`.
- **Authorization and audit:** roles (owner, admin, member) through `authorize()` in `lib/authz.ts`, and an audit log through `audit()` in `lib/audit.ts`.
- **Admin:** built-in pages under `app/(admin)`, gated in the layout, starting with a users list. Database-backed feature flags are read through `lib/flags.ts`.
- **Limits:** free pricing, with one free plan in the plans file read through `lib/billing/entitlements.ts`.
- **Product surface:** a client-rendered app under `app/(app)` behind login, not indexed.
- **Public API:** REST under `app/api/v1`, authenticated by API keys (`lib/api-keys.ts`), with an OpenAPI document generated from shared zod schemas.
- **Exports and deletion:** CSV export through `lib/export.ts`. Deletes are hard deletes.
- **UI:** shadcn/ui primitives in `components/ui`, one fixed brand scheme, tokens as CSS variables in `app/globals.css`, system fonts, desktop only with a 1024px minimum width, one language.
- **Operations:** pino structured logs through `lib/log.ts`, GitHub Actions running `npm run check`, Vitest unit tests only, and a Stop hook that reports failing checks.

## Build this first

1. **Add the domain schema.**
   - Add `drivers` (name, phone, vehicle label, availability: `available`, `on_job`, `off_duty`) to `db/schema`.
   - Add `jobs` (reference, pickup address, drop-off address, scheduled window start and end, status: `unassigned`, `assigned`, `en_route`, `delivered`, `failed`, nullable `driver_id`, notes, timestamps).
   - Give both tables `user_id`, generate the migration with `npm run db:generate` in the same commit, and list `drivers` in `lib/account-deletion.ts` because it holds personal data.
   - Verify: `check:migrations` passes, and `tests/tenancy` has cases proving both tables are only readable through `withOwner()`.

2. **Write the dispatch rules as pure functions in `lib/dispatch/`.**
   - Write the allowed status transitions: `unassigned → assigned → en_route → delivered | failed`, plus unassign back to `unassigned` before `en_route`.
   - Write the assignment rules: only an `available` driver can be assigned; assigning sets the driver to `on_job`; finishing or failing a job frees the driver.
   - Add a "maximum active jobs" limit to the free plan in the plans file and read it only through `lib/billing/entitlements.ts`.
   - Verify: unit tests cover every legal and illegal transition, and a test in `tests/billing` proves that creating a job over the limit is refused.

3. **Register permissions, then build the server actions.**
   - Add `job.create`, `job.assign`, `job.updateStatus`, `job.delete`, `driver.create`, `driver.update`, `driver.delete` and `dispatch.export` to the permission table in `lib/authz.ts`, with tests in `tests/authz` showing what each role is refused.
   - Implement the actions so that each one parses input with a zod schema from `lib/validate.ts`, calls `authorize()` first, queries through `withOwner()`, and calls `audit()` in the same transaction.
   - Verify: `check:authz`, `check:audit-log` and `check:tenancy` pass with the new actions enumerated.

4. **Publish live changes through `server/ws.ts`.**
   - After a job or driver mutation commits, publish a typed event (`job.changed`, `job.deleted`, `driver.changed`) to the sockets of the owning account only.
   - Authenticate the socket with the same session as HTTP, and validate the event payload with a shared zod schema.
   - Put the live push behind a `live-updates` flag from `lib/flags.ts`. With the flag off, the board still works with a manual refresh button.
   - Verify: a unit test on the routing function proves an event for one user's job is never delivered to another user's connection, and that an unauthenticated connection is rejected.

5. **Build the dispatch board at `app/(app)/dispatch`.**
   - Show one column per job status and a side panel listing drivers with their availability.
   - Add a "new job" dialog, an assign-driver control on each unassigned job, status buttons that offer only legal next states, and a confirmed delete.
   - Apply incoming socket events to the board state through a pure reducer in `lib/dispatch/`. Show a visible connection indicator (live, reconnecting, offline) and refetch on reconnect.
   - Format times with `Intl`, compose from `components/ui` primitives, and show a notice below 1024px that the tool is desktop only.
   - Verify: reducer unit tests cover create, update, delete and out-of-order events, and a job changed in one browser window appears in a second window of the same account without a refresh.

6. **Expose the same operations under `app/api/v1`.**
   - Add `GET /jobs`, `POST /jobs`, `PATCH /jobs/{id}/status`, `POST /jobs/{id}/assignment` and `GET /drivers`, authenticated by API key through `lib/api-keys.ts`.
   - Call the same domain functions as the server actions, so authorization, ownership scope, audit and the live event all apply.
   - Register each route in `app/api/v1/openapi.ts` with the shared zod schemas, then regenerate and commit `public/openapi.json`.
   - Verify: `check:openapi` passes, and a status change made through the API with a key shows up live on that account's board.

7. **Add CSV export of jobs and drivers.**
   - Add an "Export CSV" action on the board that streams through `lib/export.ts`.
   - Verify: `check:export` passes, with a test that a jobs export never contains another user's rows and that it writes an audit row.

8. **Complete the admin pages the MVP needs under `app/(admin)`.**
   - Confirm an admin can issue an invite and that the single-use link is shown on screen to copy, since there is no email.
   - Confirm an admin can flip `live-updates`, and that the users list shows each user's role.
   - Add only what is missing, and do not add gating inside pages.
   - Verify: unit tests prove signup without a valid token is refused and a used token cannot be reused.

9. **Make it run as shipped.**
   - Make sure the Dockerfile and compose file start the app, the WebSocket process and Postgres, with migrations run at the entrypoint.
   - Validate any new environment variables in `lib/env.ts`.
   - Verify: `docker compose up` gives a working board on a clean database, the health route responds, and `check:image` passes.

## Do not

- **Do not share one board across accounts.** Tenancy is single-account, so a dispatcher sees only their own jobs and drivers. If the operations team needs a common board, stop and use the `revisit-decision` skill on `pe.tenancy` rather than loosening `withOwner()` or broadcasting across users.
- **Do not send or depend on email.** There are no invite emails, notifications or password-reset mails; invite links are copied by hand.
- **Do not add out-of-scope services.** No Stripe or paid plans, analytics or tracking, file uploads (including proof-of-delivery photos or CSV import), i18n library, web fonts, dark mode or Storybook.
- **Do not add Playwright or browser tests.** Keep logic in `lib/` so Vitest can cover it.
- **Do not build phone or tablet layouts or soft delete.** Deletes are permanent, confirmed in the UI and audited.
- **Do not swap the realtime mechanism.** No polling or server-sent events in place of the WebSocket process, and never trust a user id from a socket payload or request body.
- **Do not add scope beyond the steps above.** No maps, route optimisation, driver-facing app or driver logins.
- **Do not touch the gates.** Do not edit an existing file under `drizzle/`, weaken a `check:*` script or hook, or add a dependency without recording why in `DECISIONS.md`.

## Done when

- `npm run check` exits clean with all `check:*` scripts passing and no check skipped or weakened.
- On a fresh `docker compose up`, an invited user can sign up, create drivers and jobs, assign a driver and move a job to `delivered`.
- A second window on the same account, and a client calling `/api/v1` with an API key, both produce changes that appear on the board live.
- A second account sees none of the first account's jobs or drivers on the board, over the socket, through the API or in the CSV export.
- Every mutation made during that walkthrough has a row in the audit log.
- `public/openapi.json` and the new migration are committed, and nothing in `DECISIONS.md` has been contradicted or worked around.
