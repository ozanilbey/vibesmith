# Build prompt for clinic-booking

Before anything else, read `CLAUDE.md` and `DECISIONS.md` in this repository. They record decisions
that were made deliberately. If a step below seems to require deviating from one, stop and ask
(the `revisit-decision` skill is the way to change one) instead of working around it. Hooks in
`.claude/settings.json` will refuse some deviations outright. Run `npm run check` before declaring any step done.

## Goal

Build the first working version of an appointment booking tool for one physiotherapy clinic. A receptionist books, reschedules and cancels patient appointments across three therapists' calendars, and each therapist sees their own day update live. The MVP is a staff-only tool: patients are records in the system, not users of it.

## What exists already

The scaffold is generated and its checks pass. Read `CLAUDE.md` and `DECISIONS.md` before writing code; the rules there are binding and are not repeated here. Confirm each helper named below exists before relying on it.

- **Stack:** Next.js with Drizzle over Postgres (local via docker compose). Migrations are generated, committed and applied by hand with `npm run db:migrate`.
- **Sign-in and signup:** Better Auth with email and password. Signup is invite-only with single-use tokens, and an admin page issues the invites.
- **Tenancy:** organisations and memberships, with the clinic as one organisation. Every domain table carries `organisation_id` and is queried through `withTenant()`.
- **Authorization:** roles plus a permissions table, checked through `authorize()` in `lib/authz.ts`.
- **Audit:** `audit()` in `lib/audit.ts` runs in the same transaction as the change. A test enumerates server actions and fails when one does not write an audit row.
- **Deletion:** soft delete with `deleted_at` and `withLive()`. A purge route removes rows after 30 days.
- **Billing:** one flat Stripe subscription with a time-limited trial derived from `trial_ends_at`, gated through `lib/billing/entitlements.ts`.
- **Privacy:** GDPR account export and deletion endpoints. `lib/account-deletion.ts` lists every table holding personal data.
- **Email:** Resend behind `send()` in `lib/email.ts` with React Email templates in `emails/`. Email is logged, not sent, in development.
- **Admin:** an `app/(admin)` route group gated on the server, with a users list.
- **Exports:** streaming CSV through `lib/export.ts`.
- **Live updates:** a server-sent events route under `app/api/events` with a subscribe helper.
- **Interface:** Radix primitives styled with Tailwind, tokens as CSS variables in `app/globals.css`, light scheme only, system fonts, WCAG AA, mobile-first.
- **Public pages:** server-rendered under `app/(public)`.
- **Operations:** Sentry and pino logging, a Dockerfile with standalone output, GitHub Actions running `npm run check`, husky pre-commit, and a Stop hook that blocks the turn while a check fails.
- **Not present, by decision:** analytics, feature flags, impersonation, moderation, uploads, a public API, i18n, Storybook and preview deploys.

## Build this first

1. **Add the domain schema.**
   - Add these tables in `db/schema`, each with `organisation_id` and `deleted_at`:
     - `patients`: name, phone, optional email.
     - `therapist_hours`: membership id, weekday, start and end time.
     - `appointments`: patient id, therapist membership id, `starts_at` and `ends_at` as `timestamptz`, a status of `booked`, `completed`, `cancelled` or `no_show`, and an optional short note.
   - Add a `timezone` column to the organisation.
   - Generate the migration in the same commit.
   - Add a case for each new table in `tests/tenancy`, and list `patients` and `appointments` in `lib/account-deletion.ts`.
   - *Verify:* `check:migrations`, `check:tenancy`, `check:soft-delete` and `check:privacy` pass.

2. **Seed the permissions and three roles.**
   - Permissions: `patient.manage`, `appointment.create`, `appointment.reschedule`, `appointment.cancel`, `appointment.set-status`, `schedule.manage` and `export.run`, alongside the existing `admin.access`.
   - Roles:
     - **Clinic admin** has everything.
     - **Receptionist** has patient and appointment management plus export.
     - **Therapist** reads the whole clinic calendar and may use `appointment.set-status` only on their own appointments.
   - Make sure an invite carries the role the new member receives, extending the invites table if it does not.
   - *Verify:* `tests/authz` has a case per role showing an allowed and a refused action, including a therapist refused on a colleague's appointment.

3. **Build patient management.**
   - Add server actions to create, edit and soft-delete a patient.
   - Add a searchable patients list and a patient page showing that patient's appointments.
   - *Verify:* a unit test shows a deleted patient disappears from the list but the row remains with `deleted_at` set, and `check:audit-log` passes.

4. **Build the booking rules as server actions.**
   - Actions: `bookAppointment`, `rescheduleAppointment`, `cancelAppointment` and `setAppointmentStatus`.
   - A booking must fall inside the therapist's working hours.
   - A booking must not overlap another live, non-cancelled appointment for the same therapist. Enforce this in the database inside the transaction, not only in application code.
   - Booking and rescheduling require an active subscription or a running trial through `lib/billing/entitlements.ts`. Viewing, cancelling and exporting stay available when unpaid.
   - *Verify:* unit tests cover the following:
     - an out-of-hours booking is refused;
     - two concurrent overlapping bookings result in exactly one appointment;
     - an expired-trial organisation is refused in `tests/billing`;
     - a cancelled slot can be rebooked.

5. **Build the calendar.**
   - The receptionist's day view shows the three therapists side by side on desktop and one therapist at a time, with a switcher, at 375px.
   - Selecting a free slot opens a Radix dialog to pick or create a patient and a duration of 30, 45 or 60 minutes.
   - An existing appointment opens the reschedule, cancel and status actions that the user's permissions allow.
   - A therapist lands on "My day", which lists their own appointments.
   - Format all times with `Intl` in the organisation's timezone.
   - *Verify:* `check:a11y` and `check:responsive` cover the calendar and pass.

6. **Make the calendar live.**
   - Publish an event on the existing SSE route after every appointment mutation, scoped to the organisation.
   - Subscribe from the calendar and "My day" so they refresh without a reload.
   - *Verify:* a Playwright test with two sessions shows a receptionist's booking appear on the therapist's "My day" without a refresh. A test shows a subscriber in another organisation receives nothing.

7. **Send appointment emails.**
   - Add React Email templates for confirmed, rescheduled and cancelled appointments.
   - Send them through `send()` to the patient when they have an email address.
   - *Verify:* a unit test asserts the correct template and recipient for each action, and that nothing is sent for a patient without an email.

8. **Add admin pages and exports.**
   - Add a working-hours editor for each therapist under `app/(admin)`, gated by `schedule.manage`.
   - Add CSV export of appointments (with a date range) and of patients through `lib/export.ts`, gated by `export.run`.
   - Replace the placeholder copy on the public home page with a server-rendered description of the product.
   - *Verify:* `check:export`, `check:admin` and `check:ssr` pass.

9. **Cover the main flows with Playwright.**
   - Admin invites a receptionist, who signs up with the token and gets the receptionist role.
   - Receptionist creates a patient, books an appointment, reschedules it and cancels it.
   - Therapist signs in, sees "My day" and marks an appointment completed.
   - Receptionist is refused the working-hours editor.
   - *Verify:* `check:e2e` passes in both desktop and phone viewports.

## Do not

- Do not give patients accounts, a self-booking page or any open signup. Signup is invite-only and staff-only.
- Do not add a public booking form or any unauthenticated mutation. The public page is read-only and server-rendered, with no `"use client"` in `app/(public)`.
- Do not add per-seat or per-therapist pricing, plan tiers or usage limits. Billing is one flat subscription with a trial.
- Do not store an "is trialing" flag or decide entitlements in the UI.
- Do not add analytics, feature flags, impersonation, an i18n library, Storybook, web fonts, dark mode or a prebuilt styled component kit.
- Do not accept file uploads. That rules out referral letters, scans and patient photos.
- Do not add a WebSocket server, a public API, an iCal feed or route handlers for mutations.
- Do not hard-delete patients or appointments outside the purge job, and do not apply migrations automatically on deploy or container start.
- Do not store clinical or treatment notes in this version. The appointment note is for scheduling only; this is an MVP scope limit, not a recorded decision.
- Do not invent a retention period. It is undecided in `DECISIONS.md`, so leave the note and flag it in your final summary.
- Do not add reminder emails. They need a scheduler the MVP does not yet depend on.
- Do not weaken a check, a hook or a security header to make a step pass. If a decision blocks you, use the `revisit-decision` skill.

## Done when

- `npm run check` exits clean, with every check listed in `CLAUDE.md` passing. That includes `check:image` and the full Playwright run. The Stop hook will not let the turn end otherwise.
- Each of the nine steps above has the tests named in its verify line, and those tests fail if the behaviour is removed.
- A receptionist can go from an invite email to a booked, rescheduled and cancelled appointment for any of the three therapists using only the UI, at 375px and on desktop. The affected therapist sees each change live.
- New migrations are committed alongside their schema changes, and your final summary says `npm run db:migrate` must be run before deploying.
- Any dependency you added is recorded with its reason in `DECISIONS.md`, and no recorded decision has been changed.
- Your final summary lists what was built, anything skipped and why, and the open items for a person: the retention period, branch protection on `main` and installing the Renovate app.
