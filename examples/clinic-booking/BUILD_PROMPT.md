# Build prompt for clinic-booking

Before anything else, read `CLAUDE.md` and `DECISIONS.md` in this repository. They record decisions
that were made deliberately. If a step below seems to require deviating from one, stop and ask
(the `revisit-decision` skill is the way to change one) instead of working around it. Hooks in
`.claude/settings.json` will refuse some deviations outright. Run `npm run check` before declaring any step done.

## Goal

Build the first working version of an appointment booking system for a physiotherapy clinic, in which a receptionist books, reschedules and cancels patient appointments across three therapists, and each therapist sees their own day. The MVP is finished when the clinic's staff can run a real working day in it without double-bookings, on a phone or a desktop.

## What exists already

The scaffold is in place and already encodes every decision in `DECISIONS.md`. Read that file and `CLAUDE.md` before writing code; the rules there apply to every step below and are not repeated here.

- **Stack**: Next.js with server actions, Drizzle over Postgres (local via docker compose), Better Auth with email and password, and Playwright and Vitest wired into `npm run check`.
- **Tenancy and access**: organisations and memberships, with the clinic as one organisation. Roles are backed by a permissions table, with `authorize()` in `lib/authz.ts` and `withTenant()` in `lib/tenant.ts`.
- **Signup**: invite-only, using single-use tokens and an admin page to issue them.
- **Billing**: one flat Stripe subscription with a time-limited trial. Entitlements live in `lib/billing/entitlements.ts`, and trial state is derived from `trial_ends_at`.
- **Administration**: built-in admin pages under `app/(admin)`, `audit()` in `lib/audit.ts`, streaming CSV through `lib/export.ts`, and soft delete with `deleted_at` and `withLive()`.
- **Privacy**: GDPR export and deletion endpoints, with personal-data tables registered in `lib/account-deletion.ts`. The retention period is still undecided.
- **Product plumbing**: Resend behind `lib/email.ts` with templates in `emails/`, an SSE route under `app/api/events` with a subscribe helper, and server-rendered public routes under `app/(public)`.
- **Interface**: Radix primitives styled with Tailwind, light scheme only, tokens as CSS variables in `app/globals.css`, system fonts, WCAG AA, mobile-first, one language.
- **Operations**: a Docker image and compose file, GitHub Actions CI, Sentry and pino logging, husky pre-commit, manual migrations, and a Stop hook that runs `npm run check`.
- **Ruled out**: analytics, feature flags, impersonation, moderation, uploads, a public API, Storybook and preview deploys.

In this MVP, patients are records managed by clinic staff; they do not have accounts.

## Build this first

1. **Add the domain schema.**
   - Create `patients` (name, email, phone, notes), `appointments` (patient, therapist membership, start, end, status of `booked`, `cancelled` or `completed`, reason) and `therapist_hours` (therapist, weekday, start and end time) in `db/schema`.
   - Give each table `organisation_id` and `deleted_at`, and store timestamps in UTC.
   - Generate the migration in the same commit and register `patients` and `appointments` in `lib/account-deletion.ts`.
   - Verify: `check:migrations` and `check:soft-delete` pass, and `tests/tenancy` has an isolation case for each new table, written before any UI.

2. **Seed the clinic's roles and permissions.**
   - Define three roles as data: clinic admin, receptionist and therapist.
   - Define the permissions `appointment.create`, `appointment.reschedule`, `appointment.cancel`, `appointment.complete`, `patient.manage`, `hours.manage` and `export.run`.
   - The receptionist manages patients and all appointments. A therapist reads the whole schedule but may only complete their own appointments and manage their own hours.
   - Verify: `tests/authz` has cases showing a therapist is refused when changing another therapist's appointment, and a receptionist is refused `admin.access`.

3. **Attach a role to invites.**
   - Extend the existing admin invite page so the clinic admin picks a role when inviting.
   - Accepting the invite creates the membership with that role.
   - Send the invite through `send()` with a template in `emails/`.
   - Verify: a Playwright test under `tests/admin` invites a receptionist, signs up with the token and lands in the clinic with the receptionist role; signup without a token is still refused.

4. **Write the booking server actions.**
   - Add `createAppointment`, `rescheduleAppointment`, `cancelAppointment`, `completeAppointment`, `upsertPatient` and `setTherapistHours`.
   - Each one parses input with zod, calls `authorize()`, runs through `withTenant()` and calls `audit()` in the same transaction.
   - Refuse an appointment that overlaps another live, non-cancelled appointment for the same therapist, or that falls outside that therapist's hours. Enforce the overlap rule inside the transaction so two simultaneous bookings cannot both succeed.
   - Refuse the booking mutations when the clinic's trial has expired and there is no active subscription, using the entitlements module.
   - Verify: unit tests cover the overlap refusal, including two concurrent attempts, the outside-hours refusal and the expired-trial refusal; `check:audit-log` passes for every new action.

5. **Build the receptionist's schedule.**
   - Add an authenticated page with a day view showing the three therapists side by side on desktop and one therapist at a time, with a switcher, at 375px.
   - Selecting a free slot opens a Radix dialog to pick or create a patient and book.
   - Selecting an appointment offers reschedule and cancel.
   - Format dates and times with `Intl` in the clinic's time zone.
   - Verify: a Playwright test signs in as the receptionist, books, reschedules and cancels an appointment, and is shown a clear error on a double-booking attempt; it runs in the phone viewport too and passes axe.

6. **Build the therapist's "my day" view.**
   - Add a page listing the signed-in therapist's appointments for a chosen date, with patient name, time and reason.
   - Add a control to mark an appointment completed.
   - Add a form to edit their own weekly hours.
   - Verify: a Playwright test signs in as a therapist, sees only their own appointments on this page, completes one and changes their hours; the receptionist's schedule then reflects the new hours.

7. **Push schedule changes live.**
   - Publish an event through the existing SSE route whenever an appointment is created, rescheduled, cancelled or completed, scoped to the organisation.
   - Subscribe from the schedule and "my day" views.
   - Verify: a Playwright test with two browser contexts shows a booking made by the receptionist appearing on the therapist's view without a reload; a unit test shows an event is never delivered to another organisation's subscriber.

8. **Email patients about their appointments.**
   - Add confirmation, rescheduled and cancelled templates to `emails/`.
   - Send them through `send()` from the matching actions when the patient has an email address.
   - Verify: unit tests assert that each action calls `send()` with the right template and recipient, and sends nothing for a patient without an email.

9. **Export appointments and patients as CSV.**
   - Add export buttons to the admin pages for appointments, filterable by date range, and for patients.
   - Run both through `lib/export.ts` and gate them on `export.run`.
   - Verify: `tests/export` has cases for both entities showing no row from another organisation appears and that soft-deleted rows are excluded; an audit row is written per export.

## Do not

- Do not add patient accounts, self-service booking or open signup; signup stays invite-only.
- Do not add a public API or route handlers for booking; mutations are server actions.
- Do not add a WebSocket server; live updates go through the SSE route.
- Do not accept file uploads, such as referral letters or patient documents.
- Do not add analytics, tracking scripts, feature flags, impersonation or Storybook.
- Do not add dark mode, web fonts, a prebuilt component kit or an i18n library.
- Do not hard-delete patients or appointments outside the purge job. Cancelling is a status change, not a delete.
- Do not add per-seat or usage-based pricing, or a free tier; there is one flat plan with a trial.
- Do not run migrations automatically on deploy or on app start.
- Do not invent a data retention period; it is undecided and belongs to the owner.
- Do not weaken a check, a hook or a security header to get a step through. Use the `revisit-decision` skill if a decision is in the way.

## Done when

- `npm run check` passes locally and in CI with every check enabled and none skipped or weakened.
- Each of the nine steps has the tests named in its "Verify" line, and those tests are part of `npm run check`.
- A receptionist, a therapist and a clinic admin can each sign in through an invite and complete their flows from steps 3, 5, 6 and 9 at 375px and on desktop, each covered by a Playwright test.
- Every schema change has a committed migration, and the pull request description says that `npm run db:migrate` must be run before deploying.
- Any dependency added along the way is recorded with its reason in `DECISIONS.md`.
