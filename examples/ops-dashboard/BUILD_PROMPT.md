# Build prompt for ops-dashboard

Before anything else, read `CLAUDE.md` and `DECISIONS.md` in this repository. They record decisions
that were made deliberately. If a step below seems to require deviating from one, stop and ask
(the `revisit-decision` skill is the way to change one) instead of working around it. Hooks in
`.claude/settings.json` will refuse some deviations outright. Run `npm run check` before declaring any step done.

## Goal

Build the first usable version of **ops-dashboard**, an internal live dispatch board where a logistics operations team creates delivery jobs, assigns them to drivers and watches status changes arrive without refreshing. The MVP is one desktop board backed by Postgres, a WebSocket feed, a small versioned REST API for other systems to push updates, and CSV export.

## What exists already

The scaffold is generated and its checks run. Read `CLAUDE.md` and `DECISIONS.md` before writing code. `CLAUDE.md` is the rules file and is not repeated here. The decisions that shape this build:

- **Access:** Email and password sign-in (Better Auth, sessions in Postgres). Signup is invite-only with single-use tokens. No email is sent, so an admin issues an invite and copies the link by hand.
- **Roles and admin:** Roles are owner, admin and member, enforced through `authorize()` in `lib/authz.ts`. Built-in admin pages live under `app/(admin)`, starting with a users list, plus invites and feature flags.
- **Ownership:** Tenancy is single-account. Every domain table carries `user_id` and every query goes through `withOwner()` in `lib/tenant.ts`. There are no teams or organisations.
- **Data:** Drizzle over Postgres with committed migrations that run on deploy. Applied migrations under `drizzle/` cannot be edited. Deletes are hard deletes.
- **Realtime:** A separate WebSocket process (`server/ws.ts`), authenticated with the same session as HTTP.
- **Public API:** REST under `app/api/v1`, authenticated with API keys (`lib/api-keys.ts`). The OpenAPI document is generated from the shared zod schemas and committed at `public/openapi.json`.
- **Cross-cutting helpers:**
  - `audit()` is called inside every mutation's transaction.
  - CSV export goes through `lib/export.ts`.
  - Limits are read through `lib/billing/entitlements.ts` from a plans file with one free plan (no Stripe).
  - Database-backed flags are read through `lib/flags.ts`.
  - Logging is pino through `lib/log.ts`.
- **UI:** The app is client-rendered inside `app/(app)` and not indexed. It uses shadcn/ui primitives, one fixed brand scheme from tokens in `app/globals.css`, and the system font. It is desktop only (minimum width 1024px), in one language, with `Intl` for formatting.
- **Delivery:** Docker image and compose (app plus Postgres), GitHub Actions running `npm run check`, and Vitest unit tests only.
- **Not present, by decision:** analytics, email, uploads, impersonation, moderation, soft delete, Storybook, i18n, preview deploys and browser tests.

One consequence to keep in view: because tenancy is single-account, a dispatcher's board shows the jobs and drivers that account owns. "Changes from others" in this MVP means changes arriving through the API (for example a driver app or TMS using that account's API key) and from the same account's other sessions. If the work seems to need one board shared across several dispatchers' accounts, stop and use the `revisit-decision` skill on `pe.tenancy`. Do not work around `withOwner()`.

## Build this first

1. **Baseline.**
   - Run `npm run check` and confirm it is green before changing anything.
   - Start the stack with docker compose.
   - Confirm you can get a first owner account in (invite-only signup). If the scaffold has no path for the first invite, add a small seed script that creates one single-use invite token, and document it in the README.
   - *Verify:* a signed-in owner reaches `app/(app)` and `app/(admin)`.

2. **Domain schema.**
   - In `db/schema`, add `drivers` (name, phone, vehicle label, availability: `available` / `busy` / `off_duty`).
   - Add `jobs` (reference, pickup address, drop-off address, scheduled window, notes, status, nullable `driver_id`, timestamps).
   - Job statuses are `unassigned`, `assigned`, `en_route`, `delivered`, `failed` and `cancelled`.
   - Both tables carry `user_id`.
   - Generate the migration with `npm run db:generate` in the same commit.
   - List `drivers` in `lib/account-deletion.ts`, because it holds names and phone numbers.
   - *Verify:* `check:migrations` passes, and a test in `tests/tenancy` shows one user's jobs and drivers are never returned to another user.

3. **Permissions and limits, before any UI.**
   - Add the actions to the permission table in `lib/authz.ts`: `job.create`, `job.assign`, `job.update_status`, `job.delete`, `driver.create`, `driver.update`, `driver.delete`, `dispatch.export`.
   - Add tests in `tests/authz` showing what each role is refused.
   - Add `maxActiveJobs` and `maxDrivers` to the free plan in the plans file, read through `lib/billing/entitlements.ts`.
   - *Verify:* `check:authz` passes, and a test in `tests/billing` shows that creating a job over the limit is refused on the server.

4. **Dispatch logic and server actions.**
   - Put the job state machine in a pure module such as `lib/dispatch/transitions.ts`. It defines which status changes are legal; for example `delivered` is terminal, and assigning requires an `available` driver.
   - Add server actions for create job, assign or unassign driver, update status, delete job, and driver create, update and delete.
   - Each action parses input with a zod schema from `lib/validate.ts`, calls `authorize()`, goes through `withOwner()`, and calls `audit()` in the same transaction.
   - *Verify:* unit tests cover every legal and illegal transition, and `check:audit-log` passes with the new actions enumerated.

5. **Live feed.**
   - In `server/ws.ts`, authenticate each connection from the HTTP session and subscribe it to its own user's channel.
   - After every committed job or driver mutation (from server actions and from the API), publish a typed event (`job.created`, `job.updated`, `job.deleted`, `driver.updated`) validated by a shared zod schema.
   - Client-to-server messages are limited to subscribe and heartbeat. Mutations stay in the server actions and the API.
   - Gate the feed behind a `live-board` flag from `lib/flags.ts`. With the flag off, the board falls back to a manual refresh button.
   - Make sure the WebSocket process is a service in the compose file and is built into the image.
   - *Verify:* unit tests with a fake socket registry show that an unauthenticated connection is refused, a `user_id` in the payload is ignored, and an event reaches only the owning user's sockets.

6. **The board.**
   - Build `app/(app)/dispatch` as the landing page after sign-in.
   - It has one column per active status (`unassigned`, `assigned`, `en_route`) and a collapsed "closed today" list for `delivered`, `failed` and `cancelled`.
   - A side panel lists drivers with their availability.
   - Dialogs cover creating a job, assigning a driver and changing status. Delete has a confirmation step.
   - A connection indicator shows live, reconnecting or offline.
   - Below 1024px, show a message that the tool is desktop only.
   - Compose from `components/ui` primitives, use token colours only, and format times with `Intl`.
   - Keep state in a pure reducer that applies feed events to the board, so it can be unit tested.
   - *Verify:* reducer tests cover out-of-order and duplicate events, and `check:tokens` and `check:lint` pass.

7. **Public API v1.**
   - Add `GET /api/v1/jobs`, `POST /api/v1/jobs`, `PATCH /api/v1/jobs/{id}/status` and `GET /api/v1/drivers`.
   - Authenticate with API keys through `lib/api-keys.ts`, scoped by the key's owner.
   - Reuse the zod schemas and transition logic from the server actions, and publish the same feed events.
   - Register every endpoint in `app/api/v1/openapi.ts`, then regenerate and commit `public/openapi.json`.
   - *Verify:* handler unit tests show that a missing or foreign key is refused, an illegal transition returns a clean error with no internals, and `check:openapi` passes.

8. **CSV export.**
   - Add jobs and drivers exports through `lib/export.ts`, filterable by date range and status.
   - Trigger them from an "Export CSV" control on the board.
   - Guard them with `authorize(user, "dispatch.export")`.
   - *Verify:* a test in `tests/export` shows the file never contains another user's rows and that an audit row is written.

9. **Admin wiring and end-to-end pass.**
   - Confirm the admin pages cover what this product needs: issue an invite and copy its link, flip `live-board`, and view users.
   - Add only what is missing, under `app/(admin)`, relying on the layout's gate.
   - Run the full flow by hand against docker compose: invite, sign up, create drivers and jobs, assign, push a status change through the API with a key, see the board update without a refresh, then export.
   - Record any dependency you added, and why, in `DECISIONS.md`.

## Do not

- Do not add teams, organisations or a cross-account shared board, and do not bypass `withOwner()` to fake one. Revisit `pe.tenancy` instead.
- Do not send email or add an email provider. Invites are links an admin copies.
- Do not add Stripe, paid plans, analytics, error trackers, web fonts, dark mode, i18n libraries, Storybook, or Playwright or any other browser test.
- Do not accept file uploads or multipart bodies. That rules out proof-of-delivery photos and CSV import.
- Do not add soft delete, an undo for deletes, or impersonation.
- Do not build phone or tablet layouts. The minimum is 1024px.
- Do not send mutations over the WebSocket or trust any user id from a socket or request payload.
- Do not change `/api/v1` endpoints in a breaking way once they are added, and do not edit any existing file under `drizzle/`.
- Do not target serverless hosting. The WebSocket process needs the container.
- Do not weaken a check, a hook or `.claude/settings.json` to get to green.

## Done when

- `npm run check` exits clean with every `check:*` script passing, including `check:image` and `check:openapi`, and with no uncommitted diff in `public/openapi.json`.
- The new tests exist and pass. They cover job transitions, the board reducer, feed delivery scoping, the API handlers, entitlement limits, and the additions to `tests/authz`, `tests/audit`, `tests/tenancy` and `tests/export`.
- With the stack running from docker compose, the step 9 flow works end to end: a status change sent to `PATCH /api/v1/jobs/{id}/status` appears on the open board without a refresh.
- The Stop hook's `npm run check` output shows no failures. If it shows one, that failure is the next task, not a footnote.
- Your final message lists what was built per step, any dependency recorded in `DECISIONS.md`, and anything you could not verify.
