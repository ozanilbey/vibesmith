# Build prompt for ops-dashboard

Before anything else, read `CLAUDE.md` and `DECISIONS.md` in this repository. They record decisions
that were made deliberately. If a step below seems to require deviating from one, stop and ask
(the `revisit-decision` skill is the way to change one) instead of working around it. Hooks in
`.claude/settings.json` will refuse some deviations outright. Run `npm run check` before declaring any step done.

## Goal

Build the first version of an internal live dispatch dashboard where a logistics company's operations team sees every delivery job and its driver on one shared board. Dispatchers create jobs, assign drivers and move jobs through their statuses, and everyone else sees each change without refreshing.

## What exists already

The scaffold is generated and `DECISIONS.md` records every choice. Read it and `CLAUDE.md` before writing code, and follow the rules in `CLAUDE.md`. Extend the scaffold's modules; do not replace them.

- **Product:** an internal tool with one shared workspace for everyone who signs in. There is no billing, analytics, email, uploads or moderation, and no EU/UK consent flow.
- **Access:** Better Auth with email and password, with sessions in Postgres. Signup is invite-only with single-use tokens. Roles sit on the user, and `authorize()` in `lib/authz.ts` decides what each role may do.
- **Administration:** built-in admin pages live under `app/(admin)`, gated in the layout, with a users list as the first page. The scaffold provides `audit()` in `lib/audit.ts`, streaming CSV export in `lib/export.ts` and database-backed feature flags in `lib/flags.ts`. Deletes are permanent.
- **Data:** Drizzle over Postgres, with committed migrations that run on deploy. Local Postgres runs through docker compose.
- **Realtime:** a separate WebSocket process in `server/ws.ts`, authenticated with the same session as HTTP.
- **API:** versioned REST under `app/api/v1`, authenticated with API keys. The OpenAPI document is generated from the shared zod schemas and committed to `public/openapi.json`.
- **Interface:** shadcn/ui primitives, one fixed brand scheme from CSS-variable tokens, and the system font stack. It is desktop only with a 1024px minimum width, in one language, with dates and numbers formatted through `Intl`. Routes live in `app/(app)` and nothing is indexed.
- **Operations:** the app ships as a self-run Docker container with a health route. Logging is pino through `lib/log.ts`. GitHub Actions runs `npm run check`. Tests are Vitest only, and a Stop hook reports failing checks as a warning.

## Build this first

1. **Add the dispatch schema.**
   - In `db/schema`, add `drivers` (name, phone, vehicle label, availability: `available`, `on_job`, `off_duty`).
   - Add `jobs` (reference, pickup address, drop-off address, time window, notes, status: `unassigned`, `assigned`, `en_route`, `delivered`, `failed`, a nullable assigned driver, timestamps).
   - Do not add an owner or organisation column to either table.
   - Generate the migration with `npm run db:generate` and list `drivers` in `lib/account-deletion.ts`, since it holds personal data.
   - Verify: `check:migrations` passes.

2. **Define permissions before any UI.**
   - Add `job.create`, `job.assign`, `job.set-status`, `job.delete`, `driver.manage` and `job.export` to the permission table in `lib/authz.ts`, using the scaffold's existing roles.
   - Members create and assign jobs and set their status. Deleting jobs, managing drivers and exporting are for admins and above.
   - Verify: tests in `tests/authz` show each role is refused what it should be, and `check:authz` passes.

3. **Write the mutations as server actions.**
   - Cover creating a job, assigning or unassigning a driver, setting job status, deleting a job, and creating, updating and deleting a driver.
   - Each action parses its input with a zod schema from `lib/validate.ts`, calls `authorize()` first, and calls `audit()` in the same transaction.
   - Put the status transition rules in a pure module (for example `lib/dispatch/transitions.ts`): no `en_route` without a driver, and `delivered` and `failed` are terminal.
   - Assigning a driver sets the driver to `on_job`. Finishing the job returns the driver to `available`.
   - Verify: unit tests cover the transition rules and an illegal transition is refused. `check:audit-log` passes.

4. **Broadcast changes over the socket.**
   - After each committed mutation, publish a typed event (`job.created`, `job.updated`, `job.deleted`, `driver.updated`) through `server/ws.ts` to every connected, authenticated client.
   - Refuse socket connections without a valid session.
   - Client-to-server messages are limited to subscribe and presence ("viewing job X"), and are parsed with zod. Mutations stay in the server actions so they are authorised and audited.
   - Make sure the socket process runs in the compose file alongside the app.
   - Verify: unit tests cover the event schemas, the refusal of an unauthenticated connection, and the broadcast after a mutation.

5. **Build the dispatch board at `app/(app)`.**
   - Show one column per status. Each job card shows the reference, drop-off, time window and assigned driver.
   - Add a side panel listing drivers by availability, an assign control on each card, and status controls that offer only legal transitions.
   - Apply socket events to board state through a pure reducer.
   - Show a visible "reconnecting" state when the socket drops, and refetch the whole board on reconnect so nothing is stale.
   - State in the interface that the minimum supported width is 1024px.
   - Verify: reducer unit tests cover each event type and the refetch on reconnect.

6. **Add job and driver management screens.**
   - Build a create-job form, and a drivers page to add, edit and delete drivers.
   - The forms use the same zod schemas as the actions.
   - Deleting a job or driver asks for confirmation first.
   - Verify: schema tests reject a job with a missing address or a time window that ends before it starts.

7. **Complete the admin pages under `app/(admin)`.**
   - Users list with role change.
   - Invite issuing that shows the single-use link for the admin to copy, since no email is sent.
   - Feature flag switches.
   - A read-only audit log view, filterable by actor and action.
   - Verify: unit tests show signup without a valid token is refused and a used token cannot be reused.

8. **Expose jobs through the API.**
   - Add `GET /api/v1/jobs`, `POST /api/v1/jobs`, `GET /api/v1/jobs/{id}` and `PATCH /api/v1/jobs/{id}/status` under `app/api/v1`.
   - Authenticate through `lib/api-keys.ts` and reuse the zod schemas and transition rules from step 3.
   - Register each endpoint in `app/api/v1/openapi.ts`.
   - API mutations are authorised, audited and broadcast exactly like UI mutations.
   - Add an admin page to issue and revoke API keys.
   - Verify: `check:openapi` passes with `public/openapi.json` committed, and a request without a key is refused in a unit test.

9. **Add CSV export of jobs.**
   - Add an export action on the board that goes through `lib/export.ts`, filterable by status and date range, gated by `job.export`.
   - Verify: `check:export` passes, and a test shows the export writes an audit row and refuses a role without the permission.

## Do not

- Do not add billing, plans, analytics, email sending, file uploads, moderation, impersonation or soft deletes.
- Do not add a `user_id` or `organisation_id` boundary to domain tables, and do not scope queries by who created a row. Access is by role only.
- Do not add open signup, a waitlist, or any switch that bypasses the invite token.
- Do not add Playwright or any browser test. Keep logic in pure modules and unit test it.
- Do not replace the WebSocket process with polling or server-sent events, and do not target serverless hosting.
- Do not add a dark mode, web fonts, raw colour values, phone layouts or an i18n library.
- Do not add a dependency or third-party script (a map or tile provider, for example) without recording why in `DECISIONS.md`.
- Do not edit an existing migration under `drizzle/`, weaken a check or hook, or use `console.*`.
- Do not work around a decision. If the MVP seems to need one changed, use the `revisit-decision` skill.

## Done when

- `npm run check` passes in full, with no check skipped or weakened.
- Using the compose stack, an invited user can sign in, create a job, assign a driver and move the job to `delivered`, and a second signed-in browser shows each change without a refresh.
- The audit log view shows every one of those mutations with its actor.
- A job created through `POST /api/v1/jobs` with an API key appears live on the board.
- An admin can download a CSV export of jobs.
