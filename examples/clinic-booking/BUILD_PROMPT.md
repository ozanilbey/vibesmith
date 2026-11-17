# Build prompt for clinic-booking

Before anything else, read `CLAUDE.md` and `DECISIONS.md` in this repository. They record decisions
that were made deliberately. If a step below seems to require deviating from one, stop and ask
(the `revisit-decision` skill is the way to change one) instead of working around it. Hooks in
`.claude/settings.json` will refuse some deviations outright. Run `npm run check` before declaring any step done.

## Goal

Build the first usable version of an appointment book for a single physiotherapy clinic: a receptionist books, reschedules and cancels appointments for patients across three therapists, and each therapist sees their own day update live. The MVP is a staff tool behind sign-in plus one indexable public clinic page; patients are records in the system, not users of it.

## What exists already

The scaffold is generated and its checks are wired. Read `DECISIONS.md` and `CLAUDE.md` before writing code and follow `CLAUDE.md` throughout; this prompt does not repeat its rules. The decisions that shape this build:

- **Stack and hosting:** Next.js with Drizzle over Postgres (local via docker compose). It ships as a self-run container with a health route, and migrations are generated, committed and applied by a person with `npm run db:migrate`.
- **Tenancy:** the clinic is an organisation. Every domain table carries `organisation_id` and every query goes through `withTenant()`.
- **Sign-in and signup:** Better Auth with email and password. Signup is invite-only, with single-use tokens issued from an admin page.
- **Authorization:** fine-grained permissions as data, checked with `authorize()` in every mutation. Built-in admin pages live under `app/(admin)` and are gated by `admin.access`.
- **Audit and deletion:** `audit()` runs inside the same transaction as every mutation. Deletes are soft (`deleted_at`, `withLive()`), with a purge route after 30 days.
- **Billing:** one flat Stripe subscription with a time-limited trial. Trial state is derived from `trial_ends_at`, and gating goes through `lib/billing/entitlements.ts`.
- **Privacy:** GDPR applies. Account export and deletion endpoints exist, and personal-data tables must be listed in `lib/account-deletion.ts`. The retention period is still undecided.
- **Email:** Resend behind `send()` in `lib/email.ts`, with React Email templates in `emails/`. In development, email is logged and not sent.
- **Realtime:** one-way server-sent events through `app/api/events`.
- **Exports:** CSV through `lib/export.ts`, tenant-scoped, rate limited and audited.
- **Interface:** Radix primitives with Tailwind, light scheme only, semantic tokens in `app/globals.css`, system font, WCAG AA, mobile-first, one language with `Intl` formatting.
- **Public pages:** routes under `app/(public)` are server-rendered and indexable. A hook blocks `"use client"` there.
- **Not in the product:** analytics, feature flags, impersonation, moderation, uploads, a public API, Storybook and preview deploys.
- **Quality gates:** unit and Playwright tests, GitHub Actions CI, husky pre-commit, Sentry with pino logs, and a Stop hook that refuses to end a turn while `npm run check` fails.

## Build this first

1. **Add the domain schema, with isolation tests before any UI.**
   - In `db/schema`, add `patients` (name, email, phone), `therapist_working_hours` (therapist membership, weekday, start and end time) and `appointments` (patient, therapist membership, `starts_at` and `ends_at` as `timestamptz`, status `booked | completed | cancelled | no_show`, a short non-clinical booking note). Each has `organisation_id` and `deleted_at`.
   - Add a timezone column to the organisation.
   - Generate the migration with `npm run db:generate`.
   - List `patients` and `appointments` in `lib/account-deletion.ts`.
   - *Verify:* each new table has a case in `tests/tenancy`, and `check:tenancy`, `check:soft-delete`, `check:privacy` and `check:migrations` pass.

2. **Seed the clinic's roles and permissions, and make invites carry a role.**
   - Define the permissions `appointments.read`, `appointments.write`, `appointments.update_own_status`, `patients.read`, `patients.write`, `working_hours.write`, `export.run` and `admin.access`.
   - Seed three roles:
     - **Clinic admin:** every permission.
     - **Receptionist:** read and write for appointments and patients, plus `export.run`.
     - **Therapist:** `appointments.read`, `patients.read`, `appointments.update_own_status`, and `working_hours.write` for their own hours only.
   - Extend the existing admin invite page so that an invite names a role and accepting it creates the membership with that role.
   - *Verify:* `tests/authz` shows a therapist cannot create an appointment or edit another therapist's hours, and a Playwright test invites a receptionist and signs them up with the token.

3. **Build patient records and therapist working hours.**
   - Add server actions and pages to create, edit and soft-delete patients, and to set each therapist's weekly working hours.
   - Parse every input with a zod schema from `lib/validate.ts`.
   - *Verify:* unit tests cover the actions, including their audit rows (`check:audit-log`), and a Playwright test has the receptionist add a patient and find them by name.

4. **Build the booking server actions.**
   - Add `createAppointment`, `rescheduleAppointment`, `cancelAppointment` and `setAppointmentStatus`.
   - A booking must fall inside the therapist's working hours.
   - A booking must not overlap another live, non-cancelled appointment for the same therapist. Enforce this in the database inside the transaction, so two simultaneous bookings cannot both succeed.
   - Gate creating and rescheduling through `lib/billing/entitlements.ts`: a clinic that is trialing or subscribed can book, and a clinic whose trial has expired unpaid can only read.
   - *Verify:* unit tests show an overlapping booking is refused, an out-of-hours booking is refused, a concurrent double booking yields exactly one row, and an expired-trial clinic is refused (`check:billing`).

5. **Build the schedule UI.**
   - Add a signed-in day view showing the three therapists' appointments. At 375px it is a per-therapist agenda list; from a larger breakpoint it becomes side-by-side columns.
   - Booking, rescheduling and cancelling happen in Radix dialogs.
   - Render times in the clinic's timezone with `Intl`.
   - Therapists land on their own day.
   - *Verify:* Playwright tests run in desktop and phone viewports, with the receptionist booking, rescheduling and cancelling, and a therapist marking an appointment completed. `check:a11y`, `check:responsive` and `check:tokens` pass.

6. **Push live updates over SSE.**
   - Publish an event, scoped to the organisation, from every appointment mutation through the existing `app/api/events` route and subscribe helper.
   - The schedule refreshes when an event arrives.
   - *Verify:* a Playwright test with two browser contexts shows the receptionist's booking appearing on the therapist's screen without a reload, and a unit test shows one clinic's events are never delivered to another.

7. **Send patient emails.**
   - Add React Email templates in `emails/` for booking confirmation, reschedule and cancellation, sent through `send()` after the transaction commits.
   - Send only when the patient has an email address.
   - *Verify:* unit tests assert the right template and recipient for each action and that nothing is sent when the transaction rolls back. In development the email appears in the log.

8. **Add CSV exports.**
   - Add an appointments export (by date range) and a patients export through `lib/export.ts`, gated by `export.run` and linked from the admin pages.
   - *Verify:* `tests/export` proves neither export contains another clinic's rows or soft-deleted rows, and that each run writes an audit row.

9. **Build the public clinic page.**
   - Add a server-rendered page under `app/(public)` with the clinic's name, the therapists, opening hours derived from working hours, and how to contact the clinic to book.
   - Export `generateMetadata` and add the page to `app/sitemap.ts`.
   - *Verify:* `check:ssr` finds the main content without JavaScript and `check:a11y` passes on the page.

## Do not

- Do not add patient accounts, patient self-booking or open signup. Signup stays invite-only and patients are records.
- Do not store clinical notes, diagnoses or treatment details. The MVP holds contact details and appointment times only.
- Do not invent a retention period; it is undecided and noted in `DECISIONS.md`.
- Do not add uploads (referral letters, scans), a public API, calendar-sync endpoints or a WebSocket server.
- Do not add analytics, tracking scripts, feature flags, impersonation, dark mode, web fonts, an i18n library or Storybook.
- Do not add per-seat or per-appointment pricing, or a stored "is trialing" flag.
- Do not hard-delete domain rows outside the purge route, write an ad hoc export query, or query without `withTenant()` and `withLive()`.
- Do not run migrations automatically on deploy or at container start.
- Do not add a dependency without recording why in `DECISIONS.md`.
- Do not work around a decision; use the `revisit-decision` skill if one blocks you.

## Done when

- `npm run check` passes locally with every check in `CLAUDE.md` green, and none has been weakened, skipped or removed.
- All nine steps are built and each step's named tests exist and pass.
- Every user-facing flow has a Playwright test in desktop and phone viewports: invite and signup, patient management, booking, rescheduling, cancelling, status update, live update, export and the public page.
- Every new server action calls `authorize()` and `audit()`, and every new table has a tenancy isolation case.
- Migrations are generated and committed, and the pull request description says `npm run db:migrate` must be run before deploy.
- A receptionist invited from the admin page can sign up, add a patient and book them with a therapist, and that therapist sees the appointment appear without refreshing.
