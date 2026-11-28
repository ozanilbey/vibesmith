# Build prompt for clinic-booking

Before anything else, read `CLAUDE.md` and `DECISIONS.md` in this repository. They record decisions
that were made deliberately. If a step below seems to require deviating from one, stop and ask
(the `revisit-decision` skill is the way to change one) instead of working around it. Hooks in
`.claude/settings.json` will refuse some deviations outright. Run `npm run check` before declaring any step done.

## Goal

Build the first usable version of an appointment booking product for a physiotherapy clinic, where a receptionist and three therapists manage patients and appointments in one shared clinic workspace. A receptionist must be able to book, reschedule and cancel appointments against each therapist's availability without ever double-booking, and each therapist must see their own day update live.

## What exists already

The scaffold is generated and passing. Read `CLAUDE.md` and `DECISIONS.md` before writing code; the rules there apply to every step and are not repeated here.

- **Product:** a customer-facing product with one flat Stripe subscription and a time-limited trial (state derived from `trial_ends_at`, with a daily downgrade job). Entitlements give a paid/unpaid split.
- **Accounts:** email and password sign-in through Better Auth, with sessions in Postgres. Signup is invite-only with single-use tokens.
- **Tenancy and permissions:** organisations and memberships, with an active organisation in the session. The clinic is one organisation. Permissions are fine-grained and stored as data behind `authorize()`.
- **Administration:** the scaffold provides
  - an audit log written through `audit()`;
  - built-in admin pages under `app/(admin)`, with a users list and invite issuing;
  - streaming CSV export through `lib/export.ts`;
  - soft delete with a 30-day window, through `deleted_at` and `withLive()`.
- **Privacy and email:** GDPR applies, so there is a consent banner, account export and deletion endpoints, and `lib/account-deletion.ts`. The retention period is still undecided. Email goes through Resend via `lib/email.ts` with React Email templates, and is logged rather than sent in development.
- **Interface:** Radix primitives styled with Tailwind, light scheme only, tokens as CSS variables in `app/globals.css`, and the system font. WCAG AA and mobile-first layout are enforced by checks.
- **Engineering:**
  - Drizzle over Postgres with committed migrations, applied manually with `npm run db:migrate`.
  - Public pages are server-rendered under `app/(public)`.
  - Live updates use the SSE route under `app/api/events`.
  - Mutations are server actions.
  - The interface is in one language, with `Intl` for formatting.
- **Operations:** the scaffold provides
  - a Docker image and compose file with a health route;
  - GitHub Actions running `npm run check`;
  - Sentry and pino logging;
  - husky pre-commit;
  - a Stop hook on `npm run check:fast`;
  - Vitest and Playwright;
  - Renovate.
- **Not included by decision:** analytics, feature flags, impersonation, moderation, file uploads, a public API, Storybook, PR previews and extra languages.

## Build this first

1. **Add the domain schema.** In `db/schema`, add four tables, each with `organisation_id` and `deleted_at`:
   - `therapists`, linked to a membership, with a display name and an active flag;
   - `availability`, holding weekly working hours per therapist;
   - `patients`, holding name, email, phone and date of birth only, with no clinical notes in the MVP;
   - `appointments`, holding therapist, patient, start and end as timestamps with time zone, a status of booked, cancelled, completed or no-show, and a short admin note.

   Add a clinic time zone to the organisation and generate the migration in the same commit. Add a `tests/tenancy` case for each new table before any UI, and list `patients` (and any other table with personal data) in `lib/account-deletion.ts`.
   *Verify:* `check:migrations`, `check:tenancy`, `check:soft-delete` and `check:privacy` pass with the new tables covered.

2. **Seed clinic roles and permissions.** Seed three roles as data:
   - `clinic-admin` has every permission, including `admin.access`.
   - `receptionist` has `patients.read`, `patients.write`, `appointments.read`, `appointments.write`, `availability.read` and `exports.run`.
   - `therapist` has `appointments.read`, `patients.read` and `availability.write` for their own availability, and can mark their own appointments completed or no-show.

   An accepted invite must join the clinic's organisation with the role chosen when the invite was issued. Extend the invites table and the admin invite page if they do not carry organisation and role yet.
   *Verify:* `tests/authz` cases show that a therapist cannot create or cancel another therapist's appointment, that a receptionist cannot reach `app/(admin)`, and that an invited therapist lands in the right organisation with the right role.

3. **Build patient management.** Add a searchable list and create, edit and soft-delete server actions for patients. Each action parses input with a zod schema, calls `authorize()`, runs through `withTenant()` and writes `audit()` in the same transaction.
   *Verify:* unit tests cover the actions, `check:audit-log` passes, and a Playwright test shows a receptionist creating and then finding a patient.

4. **Build therapist availability.** Add a page where each therapist's weekly working hours are set. A clinic admin can edit anyone's; a therapist can edit only their own. Add a pure function that returns the free slots for a therapist on a given day in the clinic time zone, from availability minus live booked appointments.
   *Verify:* unit tests for the slot function cover a full day, a partly booked day, a day off and a daylight-saving change.

5. **Build booking, rescheduling and cancelling.** Add server actions to create, move and cancel an appointment.
   - Enforce in the database, not only in the UI, that a therapist cannot have two overlapping live booked appointments. Two concurrent requests for the same slot must not both succeed.
   - Refuse bookings outside the therapist's availability.
   - Cancelling sets the status; deleting sets `deleted_at`.
   - Gate creating new appointments through `lib/billing/entitlements.ts`. A clinic whose trial has expired and that has no subscription can still read its diary but cannot book.

   *Verify:* tests show an overlapping booking refused, a concurrent double-booking refused, an out-of-hours booking refused and an unpaid organisation refused. `check:billing` and `check:audit-log` pass.

6. **Build the diary views.** Add a day view for the receptionist with the three therapists as columns; on a phone, show one therapist at a time with a switcher. Add a "my day" view for a signed-in therapist. Booking, moving and cancelling happen in a Radix dialog opened from a slot or an appointment. Format dates and times with `Intl` in the clinic time zone.
   *Verify:* Playwright tests for the receptionist flow (book, reschedule, cancel) and the therapist flow (see own day, mark completed) pass in desktop and phone viewports, with no axe violations and no horizontal scroll at 375px.

7. **Push live diary updates.** Publish appointment created, moved and cancelled events through the SSE route in `app/api/events`, scoped to the organisation, and have the diary views subscribe and refresh. Send references and times only, not patient details the viewer lacks permission to read.
   *Verify:* a Playwright test with two sessions shows a receptionist's booking appearing on the therapist's day without a reload, and a test shows another organisation's subscriber receiving nothing.

8. **Send appointment emails.** Add React Email templates in `emails/` for appointment confirmed, rescheduled and cancelled. Send them to the patient through `send()` when the patient has an email address, after the transaction commits.
   *Verify:* unit tests assert the right template and recipient for each action and that nothing is sent for a patient without an email. In development the email appears in the log.

9. **Add exports and the public page.** Add CSV export of appointments (with a date range) and of patients through `lib/export.ts`, behind `exports.run`. Add a server-rendered landing page under `app/(public)` that describes the product and links to sign-in, with metadata and a sitemap entry. It has no signup form beyond the invite link flow.
   *Verify:* `check:export` covers both exports, including the cross-tenant case, and `check:ssr` and `check:a11y` pass for the landing page.

## Do not

- Do not add open signup, a waitlist, patient self-registration, or any switch that bypasses the invite token.
- Do not add a public API, a booking widget endpoint, or route handlers beyond auth, webhooks and streaming.
- Do not add WebSockets or polling; the SSE route is the only live channel.
- Do not accept file uploads or attachments such as referral letters or scans.
- Do not add analytics, tracking scripts, feature flags, impersonation, dark mode, web fonts, an i18n library, or a prebuilt styled component kit.
- Do not hard-delete patients or appointments outside the purge job, and do not query domain tables without `withTenant()` and `withLive()`.
- Do not add per-seat or usage-based pricing, a free tier, or a stored "is trialing" flag.
- Do not run migrations automatically on deploy or container start.
- Do not invent a data retention period; it is undecided and belongs to the owner.
- Do not weaken a check, hook or security header to get a step through. Use the `revisit-decision` skill if a decision is in the way.

## Done when

- `npm run check` passes in full, including the slow checks (`check:auth`, `check:admin`, `check:a11y`, `check:responsive`, `check:image`, `check:e2e`, `check:audit`), not only `npm run check:fast`.
- Every flow above has a Playwright test: invite acceptance into a role, patient creation, booking, rescheduling, cancelling, the therapist's day, live update and export.
- Every new table has a tenancy isolation test, and every new server action is picked up by the audit test.
- Migrations are generated and committed, and the pull request description says `npm run db:migrate` must be run before deploying.
- Any dependency added has its reason recorded in `DECISIONS.md`.
- From a fresh `docker compose up`, a clinic admin can invite a receptionist and three therapists. The receptionist can then book a patient with a therapist, and that therapist sees the appointment appear on their day without refreshing.
