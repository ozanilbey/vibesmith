# Build prompt for invoice-saas

Before anything else, read `CLAUDE.md` and `DECISIONS.md` in this repository. They record decisions
that were made deliberately. If a step below seems to require deviating from one, stop and ask
(the `revisit-decision` skill is the way to change one) instead of working around it. Hooks in
`.claude/settings.json` will refuse some deviations outright. Run `npm run check` before declaring any step done.

## Goal

Build the first usable version of an invoicing and expense tracking product in which a small accounting firm (one organisation) manages its clients, issues invoices to them, and reviews expenses that clients submit with receipts. The MVP is finished when a firm can go from signup to a paid invoice and an approved expense, with every action tenant-scoped, authorised, audited and tested.

## What exists already

The scaffold is generated and passes its own checks. Read `CLAUDE.md` and `DECISIONS.md` before writing code; the rules there apply to every step and are not repeated here.

- **Stack:** Next.js on Vercel (serverless only), Drizzle over Postgres with committed migrations that run on deploy, local Postgres via docker compose.
- **Accounts:** Better Auth with email and password, open public signup, rate-limited auth endpoints.
- **Tenancy and access:** `organisations` and `memberships` tables, an active organisation in the session, `withTenant()`, a role enum on membership, and `authorize()` in `lib/authz.ts`.
- **Billing:** Stripe per-seat subscriptions with quantity equal to active members, a plans file with a free plan (nothing expires), and `lib/billing/entitlements.ts` as the only place limits are read.
- **Administration:**
  - `audit()` and the `audit_log` table.
  - Admin pages under `app/(admin)`, with a users list and a flags page.
  - Audited 30-minute impersonation that refuses billing actions.
  - Streaming CSV export in `lib/export.ts`.
  - Soft delete with `withLive()` and a purge route.
- **Product plumbing:**
  - S3-compatible uploads through `lib/storage.ts` and `lib/upload-policy.ts`.
  - Resend email through `lib/email.ts`, logged in development.
  - PostHog behind `track()`, gated by the consent banner.
  - Database-backed feature flags in `lib/flags.ts`.
  - GDPR account export and deletion endpoints.
- **Interface:**
  - shadcn/ui primitives under `components/ui`, each with a Storybook story.
  - Design tokens in `design/tokens.json`, light and dark themes following the system.
  - One typeface through `next/font`.
  - WCAG AA linting and axe tests, and a phone viewport in the Playwright tests.
  - next-intl with locale-prefixed routes.
  - A client-rendered app shell under `app/(app)`, which is not indexed.
- **API:** versioned REST under `app/api/v1` with API keys and an OpenAPI document generated from zod schemas.
- **Operations:**
  - GitHub Actions running `npm run check`, with per-PR previews on a shared preview database.
  - Sentry and pino logging.
  - A husky pre-commit hook, and a Stop hook that blocks ending a turn while checks fail.
  - Renovate for dependency updates.
- **Not present by decision:** realtime and moderation.

No domain tables for this product exist yet. Everything below is new.

## Build this first

1. **Add the domain schema.**
   - Create `clients`, `invoices`, `invoice_lines`, `expenses` and `expense_receipts` in `db/schema`, each with `organisation_id` and `deleted_at`.
   - Store money as integer minor units plus an ISO 4217 currency code, and tax as basis points per invoice line.
   - Give invoices a number that is sequential and unique per organisation, and a status of `draft`, `sent`, `paid` or `void`.
   - Give expenses a status of `submitted`, `approved` or `rejected`.
   - Generate the migration with `npm run db:generate` in the same commit.
   - *Verify:* `check:migrations` and `check:soft-delete` pass, and `tests/tenancy` has an isolation case for every new table.

2. **Extend roles and permissions for firm staff and client contacts.**
   - Add a `client` role to the membership role enum, with a nullable `client_id` on the membership that restricts that person to one client's records.
   - Add these actions to the permission table in `lib/authz.ts`: `client.manage`, `invoice.write`, `invoice.send`, `invoice.markPaid`, `invoice.read`, `expense.submit`, `expense.review`, `expense.read`.
   - Owners, admins and members act across the firm. A client contact can read invoices and submit and read expenses for their own client only.
   - Client-role memberships count as seats, because seat count is derived from memberships. If that is commercially wrong, raise it through the `revisit-decision` skill; do not special-case it.
   - *Verify:* `tests/authz` proves each role is refused what it should be, including a client contact reading another client's invoice in the same organisation.

3. **Build client management and client-contact invites.**
   - Add server actions and screens under `app/(app)` to create, edit, soft-delete and restore clients (name, billing email, address, tax id, default currency).
   - Let staff invite a client contact by email, using a template in `emails/`.
   - Set concrete free-plan limits in the plans file. Start with 2 seats and 3 clients and record the values in `DECISIONS.md`.
   - Refuse an over-limit invite or client creation on the server through the entitlements module. Sync the Stripe quantity in the same transaction as the membership change.
   - *Verify:* `tests/billing` covers the over-limit invite, the over-limit client and the free-to-paid boundary, and a Playwright test creates a client and invites a contact.

4. **Build invoices.**
   - Staff create a draft for a client, add and edit lines (description, quantity, unit price, tax rate), and see totals.
   - Compute subtotal, tax and total on the server from the lines. Never accept totals from the browser.
   - Sending assigns the number, sets `sent`, and emails the client contact a link to the invoice inside the app, behind sign-in.
   - Staff can mark a sent invoice paid, with a paid date, or void it. Only drafts can be edited or soft-deleted.
   - *Verify:* unit tests cover total calculation, numbering under concurrent sends and the allowed status transitions, and a Playwright test goes from draft to sent to paid.

5. **Build expenses with receipts.**
   - A client contact or staff member submits an expense (date, merchant, category enum, amount, currency, note) with one or more receipts.
   - Upload receipts by signed URL. Extend `lib/upload-policy.ts` to allow PDF, JPEG and PNG up to 10 MB.
   - Staff approve or reject with a reason. The submitter sees the status after `router.refresh()`.
   - *Verify:* `tests/uploads` rejects a disallowed type and an oversized file, and a Playwright test submits an expense as a client contact and approves it as staff.

6. **Expose the same operations through the public API.**
   - Add `app/api/v1` handlers to list and read clients, create, list and read invoices, and create, list and read expenses.
   - Authenticate with API keys and reuse the zod schemas the UI uses. Register every handler in `app/api/v1/openapi.ts`.
   - *Verify:* `check:openapi` passes with the regenerated `public/openapi.json` committed, and a test shows a key from one organisation cannot read another organisation's invoice.

7. **Add CSV exports.**
   - Export invoices and expenses through `lib/export.ts`, with filters for client and date range.
   - Make the exports available to staff roles only.
   - *Verify:* `tests/export` proves neither export contains another tenant's rows or soft-deleted rows, and that each export writes an audit row.

8. **Finish the cross-cutting work for the new code.**
   - Put all new user-facing text in `messages/<locale>.json`, with the same keys in every configured locale. Format amounts and dates with the next-intl formatters.
   - Declare `client_created`, `invoice_created`, `invoice_sent`, `invoice_paid`, `expense_submitted` and `expense_reviewed` in `lib/analytics-events.ts`, with ids and enums only.
   - List every new table that holds personal data in `lib/account-deletion.ts`.
   - Add a story for any new `components/ui` primitive.
   - *Verify:* `check:privacy`, `check:audit-log`, `check:a11y`, `check:responsive` and `check:storybook` pass with the new screens included.

## Do not

- Do not add public or unauthenticated invoice links or pages. Public routes are marketing and auth only, so clients view invoices after signing in.
- Do not add polling, sockets, server-sent events or background workers. Refresh after mutations and use the platform's cron for scheduled work.
- Do not add a time-limited trial, usage-based pricing, or limit checks outside the entitlements module.
- Do not add social sign-in, invite-only signup or a waitlist gate. Email and password with open signup is the decision.
- Do not add moderation, reporting or any publicly visible user content.
- Do not hard-delete domain rows outside the purge job, and do not write a query without `withTenant()` and `withLive()`.
- Do not write receipts to the filesystem or `public/`, and do not issue a signed URL before validating type and size on the server.
- Do not put emails, names, merchant names, notes or amounts typed as free text into analytics properties.
- Do not edit an existing file under `drizzle/`, bypass the pre-commit hook, or weaken a check or hook.
- Do not add a dependency (for example a PDF renderer) without recording why in `DECISIONS.md`. PDF invoices are out of scope for this MVP.

## Done when

- `npm run check` passes locally and in CI with no check, hook or lint rule weakened, skipped or exempted for the new code.
- A new user can complete this flow in a phone viewport and a desktop viewport, with a Playwright test covering each part:
  1. Sign up and create a firm.
  2. Add a client and invite a client contact.
  3. Send an invoice and mark it paid.
  4. Receive and approve an expense with a receipt.
  5. Export both lists as CSV.
- Every new table has a tenancy isolation test, every new mutation calls `authorize()` and `audit()`, and every new action has a case in `tests/authz`.
- `public/openapi.json`, `app/tokens.css` and the generated migrations are committed and current.
- `DECISIONS.md` records the free-plan limits, any added dependency, and the open question of whether client contacts count as seats.
