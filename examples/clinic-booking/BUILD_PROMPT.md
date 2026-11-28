# Build prompt for clinic-booking

Before anything else, read `CLAUDE.md` and `DECISIONS.md` in this repository. They record decisions
that were made deliberately. If a step below seems to require deviating from one, stop and ask
(the `revisit-decision` skill is the way to change one) instead of working around it. Hooks in
`.claude/settings.json` will refuse some deviations outright. Run `npm run check` before declaring any step done.

## Goal

Build the first working version of clinic-booking: a receptionist books, reschedules and cancels physiotherapy appointments for patients across the clinic's three therapists, and each therapist sees their own schedule update live. The MVP is the staff-facing booking loop for one clinic, built on the existing scaffold without bending any recorded decision.

## What exists already

The scaffold is generated and its checks pass. Read `CLAUDE.md` for the rules and `DECISIONS.md` for the reasons before writing code; this prompt does not repeat them. In short, you are starting from:

- **Stack:** Next.js with Drizzle over Postgres (local via docker compose). Migrations are generated, committed and applied by a person with `npm run db:migrate`.
- **Accounts:** Better Auth with email and password. Signup is invite-only, with single-use tokens issued from the admin pages.
- **Tenancy:** organisations and memberships. The clinic is an organisation, and every domain table carries `organisation_id` and is queried through `withTenant()`.
- **Authorization:** roles plus a permissions table behind a single `authorize()` call.
- **Audit and deletion:** `audit()` runs inside each mutation's transaction. Domain tables have `deleted_at`, reads go through `withLive()`, and a purge route removes rows after 30 days.
- **Billing:** one flat Stripe subscription with a time-limited trial derived from `trial_ends_at`, and entitlements checked on the server.
- **Privacy:** GDPR account export and deletion endpoints, driven by the table list in `lib/account-deletion.ts`. The retention period is still undecided.
- **Email:** Resend behind `lib/email.ts` with React Email templates in `emails/`. In development, email is logged, not sent.
- **Admin:** an `app/(admin)` route group gated on the server, with a users list as its first page.
- **Exports:** streaming CSV through `lib/export.ts`, tenant-scoped, rate limited and audited.
- **Live updates:** a server-sent events route under `app/api/events` with a subscribe helper.
- **Interface:** Radix primitives styled with Tailwind, light scheme only, tokens as CSS variables in `app/globals.css`, system font, WCAG AA, mobile-first.
- **Public pages:** server-rendered and indexable under `app/(public)`.
- **Operations:** a Docker image with a health route, GitHub Actions running `npm run check`, Sentry and pino logging, husky pre-commit, Renovate, and a Stop hook that refuses to end a turn while a check fails.
- **Tests:** Vitest unit tests and Playwright browser tests, including accessibility and a phone viewport.
- **Decided against:** analytics, feature flags, impersonation, moderation, file uploads, a public API, Storybook, preview deploys and a second language.

## Build this first

1. **Add the domain schema.**
   - Add `patients` (name, phone, optional email, date of birth), `availability` (weekly working hours per therapist membership) and `appointments` (patient, therapist membership, start as `timestamptz`, duration in minutes, status `booked | cancelled | completed | no-show`, optional reason for visit).
   - Give each table `organisation_id` and `deleted_at`, and generate the migration in the same commit.
   - Before any UI, add a case for each table in `tests/tenancy`, and list `patients` and `appointments` in `lib/account-deletion.ts`.
   - *Verify:* `check:tenancy`, `check:soft-delete`, `check:migrations` and `check:privacy` pass.

2. **Seed the clinic's roles as permission data.**
   - `receptionist`: manage patients; create, reschedule and cancel any appointment; run exports.
   - `therapist`: read the clinic schedule; edit their own availability; mark their own appointments completed or no-show.
   - `clinic-admin`: everything above, plus `admin.access` and invites.
   - *Verify:* tests in `tests/authz` prove a therapist cannot cancel another therapist's appointment or edit their availability, and that a receptionist cannot reach the admin pages.

3. **Build patient management.**
   - Add a searchable patient list with create, edit and soft-delete server actions.
   - *Verify:* a deleted patient disappears from the list but keeps their past appointments, and `check:audit-log` finds an audit row for every action.

4. **Build therapist availability.**
   - Add a page where a therapist (or the clinic admin, for any therapist) sets working hours per weekday.
   - *Verify:* unit tests cover overlapping or inverted time ranges being refused by the zod schema.

5. **Build the booking actions.**
   - Add `bookAppointment`, `rescheduleAppointment`, `cancelAppointment` and `setAppointmentOutcome`.
   - Inside one transaction, refuse a booking that overlaps another live, non-cancelled appointment for the same therapist, or that falls outside that therapist's availability.
   - Gate booking and rescheduling through `lib/billing/entitlements.ts`, so a clinic with an expired trial and no subscription can still read its schedule but cannot create appointments.
   - *Verify:* unit tests cover the double-booking refusal (including two simultaneous attempts), the out-of-hours refusal, and reuse of a slot after cancellation. A test in `tests/billing` covers the expired-trial refusal.

6. **Build the schedule view.**
   - Show a day view with one column per therapist, stacking to one therapist at a time on a phone, plus a week view per therapist.
   - A receptionist picks a free slot to open the booking dialog. A therapist lands on their own day.
   - Format times with `Intl`.
   - Publish booking, reschedule and cancel events through the SSE route, so an open schedule updates without a refresh and only for the same organisation.
   - *Verify:* a Playwright test with two sessions shows the receptionist's booking appearing on the therapist's screen. `check:a11y` and `check:responsive` pass on the schedule.

7. **Send patient emails.**
   - Add confirmation, reschedule and cancellation templates in `emails/`, sent through `send()` when the patient has an email address.
   - *Verify:* unit tests assert the right template and recipient for each action, and that nothing is sent for a patient without an email.

8. **Add CSV exports and an admin page.**
   - Export patients and appointments (filtered by date range) through `lib/export.ts`.
   - Add a clinic overview page under `app/(admin)` listing staff, their roles and pending invites.
   - *Verify:* `check:export` proves an export never contains another clinic's rows, and `check:admin` covers the new page.

9. **Replace the placeholder public page and cover the main flow.**
   - Replace the placeholder in `app/(public)` with a server-rendered landing page describing the product, with `generateMetadata` and a sitemap entry.
   - Add one end-to-end Playwright test of the whole loop: the admin invites a receptionist, the receptionist signs up with the token, adds a patient, books an appointment, reschedules it and cancels it.
   - *Verify:* `check:ssr`, `check:auth` and `check:e2e` pass.

## Do not

- Do not add patient accounts, patient self-booking or any signup path without an invite token. Patients are records the clinic manages.
- Do not add a WebSocket server or polling. Live updates use the existing SSE route.
- Do not accept uploads such as referral letters, scans or photos.
- Do not expose REST or `/api/v1` endpoints, calendar feeds or third-party calendar sync. Use server actions only.
- Do not add analytics, tracking scripts, feature flags, impersonation, dark mode, web fonts, Storybook or an i18n library.
- Do not hard-delete patients or appointments outside the purge route. Cancelling is a status and deleting sets `deleted_at`.
- Do not invent a data retention period. It is undecided and belongs to the owner.
- Do not apply migrations automatically on deploy or container start.
- Do not add a dependency without recording why in `DECISIONS.md`.
- Do not work around a decision or weaken a check. Use the `revisit-decision` skill instead.

## Done when

- `npm run check` passes locally with every check enabled and none skipped, edited or weakened. The Stop hook will not let the turn end otherwise.
- Each of the nine steps has the tests named in it, and the end-to-end Playwright flow from step 9 passes in both the desktop and phone viewports.
- All new migrations are committed alongside their schema changes, and the pull request description says to run `npm run db:migrate` before deploying.
- A person can run the compose stack, accept an invite as a receptionist, book a patient with one of the three therapists, and watch it appear on that therapist's schedule without a refresh.
