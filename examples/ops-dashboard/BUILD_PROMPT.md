# Build prompt for ops-dashboard

Before anything else, read `CLAUDE.md` and `DECISIONS.md` in this repository. They record decisions
that were made deliberately. If a step below seems to require deviating from one, stop and ask
(the `revisit-decision` skill is the way to change one) instead of working around it. Hooks in
`.claude/settings.json` will refuse some deviations outright. Run `npm run check` before declaring any step done.

## Goal

Build the first version of an internal live dispatch dashboard where a logistics company's operations team sees every delivery job and its driver on one board, assigns and re-assigns work, and watches status changes from colleagues appear without refreshing. The MVP is finished when a dispatcher can run a shift from the board, an admin can invite colleagues and set roles, and the company's other systems can push and read jobs through the versioned API.

## What exists already

The scaffold is generated and its decisions are recorded in `DECISIONS.md`; the rules that follow from them are in `CLAUDE.md`. Read both before writing code and follow them rather than this summary where they are more specific.

- **Audience and money:** internal tool for one team, with no billing, plans, analytics, consent flow or email provider.
- **Access:** sign-in is email and password through Better Auth with sessions in Postgres. Signup is invite-only with single-use tokens.
- **Workspace:** everyone shares one workspace. Domain tables have no owner or organisation column, and what a person may do is decided by role through `authorize()` in `lib/authz.ts`.
- **Administration:**
  - Built-in admin pages live under `app/(admin)`, gated in the layout, with a users list as the first page.
  - The audit log is written by `audit()` inside the mutation's transaction.
  - CSV export goes through `lib/export.ts`.
  - Feature flags are database-backed, read through `lib/flags.ts`.
  - Deletes are permanent.
- **Data:** Postgres with Drizzle. Migrations are generated, committed and applied on deploy, and applied migration files cannot be edited.
- **Realtime:** a separate WebSocket process, `server/ws.ts`, authenticated with the HTTP session.
- **API:** versioned REST under `app/api/v1`, with zod schemas registered in `app/api/v1/openapi.ts`, API keys through `lib/api-keys.ts`, and a generated, committed `public/openapi.json`.
- **Interface:**
  - shadcn/ui primitives in `components/ui`.
  - One fixed brand scheme, with colours from tokens in `app/globals.css`.
  - System font stack.
  - One language, with `Intl` for dates and numbers.
  - Desktop only, with a minimum supported width of 1024px.
  - Product routes in `app/(app)`, not indexed.
- **Operations:**
  - Docker image with Next.js standalone output and a compose file for app plus Postgres.
  - A health route.
  - pino structured logs through `lib/log.ts`.
  - GitHub Actions running `npm run check`.
  - Vitest unit tests only, no browser tests.
  - A Stop hook that runs `npm run check:fast` and warns.

## Build this first

1. **Model the dispatch domain.**
   - Add `drivers` (name, phone, vehicle label, availability: `available`, `on_job`, `off_shift`) to `db/schema`.
   - Add `jobs` (reference, pickup address, drop-off address, pickup window, priority, notes, status, nullable `driver_id`, timestamps) to `db/schema`.
   - Job status is one of `unassigned`, `assigned`, `en_route`, `delivered`, `failed`, `cancelled`.
   - Add no owner or organisation column.
   - Generate the migration with `npm run db:generate` in the same commit.
   - *Verify:* `npm run check:migrations` passes and the migration applies to the compose Postgres.

2. **Define roles and permissions before any UI.**
   - Use three roles: `admin`, `dispatcher` and `viewer`.
   - Add the actions `job.create`, `job.update`, `job.assign`, `job.set-status`, `job.delete`, `driver.create`, `driver.update`, `driver.delete` and `export.run` to the permission table in `lib/authz.ts`.
   - Viewers read only, dispatchers do everything except deletes and admin access, and admins do everything.
   - *Verify:* tests in `tests/authz` show each role is refused what it should be, and `npm run check:authz` passes.

3. **Write the job rules as pure functions, then the server actions.**
   - Put the allowed status transitions in a `lib/` module with unit tests:
     - `unassigned → assigned → en_route → delivered | failed`.
     - `cancelled` is reachable from any non-final state.
     - Assigning requires an `available` driver.
     - Finishing a job frees the driver.
   - Add server actions for creating, editing, assigning, unassigning, changing status and deleting jobs, and for creating, editing and deleting drivers.
   - Each action parses input with zod, calls `authorize()` first and calls `audit()` in the same transaction.
   - *Verify:* `npm run check:unit` and `npm run check:audit-log` pass, and an illegal transition is refused in a test.

4. **Broadcast changes over the WebSocket.**
   - After a job or driver mutation commits, publish a typed event (`job.created`, `job.updated`, `job.deleted`, `driver.updated`) through `server/ws.ts` to every connected session.
   - Parse any message a client sends with zod, and reject sockets without a valid session.
   - Keep event building and message parsing in functions that can be unit tested.
   - *Verify:* unit tests cover the event payloads and the rejection of an unauthenticated connection, and two signed-in browser windows show each other's changes without a refresh.

5. **Build the dispatch board in `app/(app)`.**
   - Show one column per active status (`unassigned`, `assigned`, `en_route`) and a collapsed "finished today" list.
   - Each job card shows the reference, addresses, pickup window formatted with `Intl`, priority and driver.
   - Add a side panel listing drivers by availability.
   - Add dialogs to create a job, assign a driver and change status, plus a confirmation dialog before a delete.
   - Add a connection indicator that shows when the socket is down and refetches on reconnect.
   - Hide controls a viewer may not use; the server still enforces them.
   - Below 1024px, show a notice that the tool is desktop only.
   - Compose from `components/ui` primitives and tokens only.
   - *Verify:* `npm run check:tokens` and `npm run check:lint` pass, and a dispatcher can take a job from created to delivered on the board.

6. **Complete the admin pages under `app/(admin)`.**
   - On the users list, add role changes.
   - Add an invites page that issues a single-use token and displays the signup link to copy, since there is no email.
   - Add a flags page to flip entries in `feature_flags`.
   - Add an audit log page with a filter by actor and target.
   - Check how the first admin comes to exist in the scaffold. If nothing does it, add a seed script that issues the first invite, without bypassing the token check in signup.
   - *Verify:* unit tests show signup without a valid token is refused and a used token cannot be reused, and a non-admin is refused `admin.access`.

7. **Expose jobs through the public API.**
   - Under `app/api/v1`, add `GET /jobs` (filter by status, paginated), `GET /jobs/{id}`, `POST /jobs`, `PATCH /jobs/{id}/status` and `GET /drivers`.
   - Authenticate with API keys through `lib/api-keys.ts`.
   - Reuse the zod schemas and transition rules of the server actions, and write audit rows and broadcast events as the UI does.
   - Add an admin page to create and revoke API keys.
   - Register every endpoint in `app/api/v1/openapi.ts` and commit the regenerated `public/openapi.json`.
   - *Verify:* `npm run check:openapi` passes, and a job posted with an API key appears on an open board.

8. **Add CSV export of jobs and drivers.**
   - Add an "Export CSV" action on the board for jobs (with the current status and date filters) and one for drivers.
   - Both stream through `lib/export.ts`, are authorised with `export.run`, rate limited and audited.
   - *Verify:* `npm run check:export` passes and the downloaded file matches the filtered board.

9. **Make the container setup run the whole product.**
   - Make sure the Dockerfile and compose file start the Next.js app, the WebSocket process and Postgres.
   - Migrations run at the entrypoint before the app starts.
   - The health route reports database reachability.
   - Mutations and socket connections are logged through `lib/log.ts` with structured fields.
   - *Verify:* `docker compose up` on a clean checkout gives a working board with live updates, and `npm run check:image` passes.

## Do not

- Do not add billing, plans, entitlements, analytics, a consent flow, an email provider or any feature that needs email, such as password reset by email or emailed invites.
- Do not add open signup, a waitlist or an environment flag that skips the invite check.
- Do not add `user_id`, `organisation_id` or any per-row ownership scope to domain tables. Do not add impersonation, moderation or soft deletes.
- Do not accept file uploads or multipart bodies, including CSV import and proof-of-delivery photos.
- Do not replace the WebSocket process with polling or server-sent events. Do not trust a user id from a socket payload, and do not target serverless hosting.
- Do not add Playwright or any browser test, Storybook, web fonts, a light/dark toggle, an i18n library, phone layouts, raw colour values or arbitrary Tailwind values.
- Do not change an endpoint under `/api/v1` in a breaking way once it is committed, and do not edit a migration that already exists under `drizzle/`.
- Do not add a dependency without recording why in `DECISIONS.md`, and do not weaken a check, hook or security header. If a step seems to need any of the above, use the `revisit-decision` skill instead of working around it.

## Done when

- All nine steps are built and each step's verification holds.
- `npm run check` passes in full, including the slow checks `check:audit` and `check:image`, with no check skipped, weakened or removed. The Stop hook only warns and only runs `npm run check:fast`, so a quiet Stop hook is not proof.
- New logic has Vitest coverage: status transitions, the permission table, invite token handling, WebSocket event building and authentication, API handlers and export.
- On a clean `docker compose up`, this walkthrough works:
  1. An admin signs up from the first invite and invites a dispatcher and a viewer.
  2. The dispatcher creates a job, assigns a driver and moves the job to delivered.
  3. The viewer's open board shows each change live, and the viewer cannot mutate anything.
  4. A job posted through `/api/v1/jobs` with an API key appears on the board.
  5. The CSV export downloads.
  6. The audit log page lists every one of those actions.
- `public/openapi.json` and all generated migrations are committed, and the working tree is clean after `npm run check`.
