# Build prompt for invoice-saas

Before anything else, read `CLAUDE.md` and `DECISIONS.md` in this repository. They record decisions
that were made deliberately. If a step below seems to require deviating from one, stop and ask
(the `revisit-decision` skill is the way to change one) instead of working around it. Hooks in
`.claude/settings.json` will refuse some deviations outright. Run `npm run check` before declaring any step done.

## Goal

Build the first usable version of invoice-saas: an accounting firm signs up, adds its clients, issues invoices to them and tracks their expenses with receipts, while each client's own users can sign in to see their invoices and submit expenses. Everything is built on the existing scaffold and its recorded decisions, with no new infrastructure.

## What exists already

The scaffold is generated and passes its own checks. Read `CLAUDE.md` and `DECISIONS.md` before writing code; `CLAUDE.md` is the rules file and is not repeated here. The decisions give you the following.

- **Tenancy and access**
  - Organisations and memberships exist, with an active organisation in the session. In this product an organisation is an accounting firm.
  - Every domain table carries `organisation_id` and is queried through `withTenant()`.
  - Roles (owner, admin, member) are enforced through `authorize()` in `lib/authz.ts`.
  - Sign-in is Better Auth email and password, with open public signup and rate-limited auth endpoints.
- **Data**
  - Drizzle over Postgres, with committed migrations that run on deploy.
  - Soft delete uses `deleted_at`, `withLive()` and a purge route, with 30-day recovery.
  - `audit()` must be called inside every mutation's transaction.
- **Billing**
  - Stripe per-seat subscriptions, with quantity equal to active members.
  - A plans file includes a free plan with low limits and no expiry.
  - Limits are read only through `lib/billing/entitlements.ts`.
- **Admin**
  - `app/(admin)` is gated on the server and has a users list.
  - Feature flags are database-backed, with an admin page.
  - Impersonation is audited, lasts 30 minutes, and refuses billing actions.
- **Product plumbing**
  - Email goes through Resend via `lib/email.ts` and is logged in development.
  - Uploads go to S3-compatible storage through signed URLs, via `lib/storage.ts` and `lib/upload-policy.ts`.
  - CSV export goes through `lib/export.ts`.
  - PostHog sits behind `track()` and is gated by the consent banner.
  - GDPR account export and deletion endpoints exist.
- **API**
  - Versioned REST lives under `app/api/v1`, authenticated by API keys.
  - The OpenAPI document is generated from the shared zod schemas and committed.
- **Interface**
  - The app is client-rendered behind login in `app/(app)`; only marketing and auth pages are public.
  - Text goes through next-intl with locale-prefixed routes.
  - Components are shadcn/ui primitives, styled from `design/tokens.json` with light and dark themes and one `next/font` typeface.
  - WCAG AA, mobile-first layout and Storybook are all enforced by checks.
- **Operations**
  - Hosting is Vercel, serverless only, with per-PR previews on a shared preview database.
  - GitHub Actions runs `npm run check`.
  - Sentry and pino handle errors and logs.
  - husky runs pre-commit checks, and a Stop hook refuses to end a turn while `npm run check` fails.
  - Tests are Vitest plus Playwright.
- **No realtime and no moderation**, by decision.

## Build this first

1. **Domain schema.**
   - Add four tables in `db/schema`, each with `organisation_id` and `deleted_at`:
     - `clients`: name, contact email, billing address, tax id.
     - `invoices`: client, per-organisation sequential number, issue date, due date, ISO 4217 currency, and status `draft | sent | paid | void`.
     - `invoice_lines`: description, quantity, unit price and tax rate.
     - `expenses`: client, submitter, date, amount, currency, category enum, optional receipt object key, and status `submitted | approved | rejected`.
   - Store money as integer minor units and tax rates as basis points. Do not use floats.
   - Generate the migration with `npm run db:generate`.
   - Add every table holding personal data to `lib/account-deletion.ts`.
   - *Verify:* `check:migrations`, `check:soft-delete` and `check:privacy` pass, and each new table has an isolation case in `tests/tenancy`.

2. **Client role and permissions.**
   - Add a `client` role to the membership role enum.
   - Add a nullable `client_id` on memberships, in a new migration, to link a client user to one client record.
   - Add these actions to the permission table in `lib/authz.ts`:
     - `client.create`, `client.update`, `client.delete`
     - `invoice.create`, `invoice.update`, `invoice.send`, `invoice.markPaid`, `invoice.void`
     - `expense.submit`, `expense.review`, `expense.delete`
   - Firm roles (owner, admin, member) manage the firm's records.
   - A `client` member may only read invoices for their own client that are not drafts, and may only submit and read expenses for their own client.
   - *Verify:* `tests/authz` has a refusal case for each role and action, including a client user reading another client's invoice.

3. **Clients.**
   - Add a list, a create/edit form and a soft delete with restore, under `app/(app)`.
   - Back them with server actions that parse input with zod, call `authorize()` and `audit()`, and go through `withTenant()` and `withLive()`.
   - Add a client-count limit per plan to the plans file, low on the free plan, read through the entitlements module.
   - Allow inviting a client user from the client's page. The invite reuses the existing invite path and its seat check.
   - *Verify:* a `tests/billing` case proves creating a client over the free limit is refused on the server, and a Playwright test covers create, edit and delete.

4. **Invoices.**
   - Create and edit a draft with line items.
   - Compute subtotal, tax and total on the server from the lines; never trust totals sent by the client.
   - Assign the invoice number inside the transaction that first sends it, so numbers are gapless per organisation.
   - Allow only the transitions draft to sent, sent to paid, and draft or sent to void, enforced on the server.
   - Sent invoices are immutable except for status.
   - Show overdue as derived at read time (status `sent` and due date passed), not stored.
   - *Verify:* unit tests for totals, numbering under concurrent sends and every illegal transition, plus a Playwright test that creates an invoice, sends it and marks it paid.

5. **Sending invoices.**
   - `invoice.send` emails the client's contact address through `send()` in `lib/email.ts`.
   - Use a React Email template in `emails/` showing number, amounts, due date and a link to the invoice in the app.
   - Ship this behind a flag from `lib/flags.ts`, read on the server.
   - *Verify:* a unit test asserts the send action writes an audit row, changes status and calls `send()` once, and that with the flag off the action is refused.

6. **Expenses.**
   - Firm staff and client users submit an expense for a client, optionally attaching a receipt.
   - Receipts are PDF, JPEG or PNG, with the size limit set in `lib/upload-policy.ts`, uploaded by signed URL through `lib/storage.ts`.
   - Firm staff approve or reject. Receipts are read back only through a signed URL issued after `authorize()`.
   - *Verify:* `tests/uploads` rejects a disallowed type and an oversized file, and a Playwright test covers a client user submitting an expense and a firm member approving it.

7. **Overview screen.**
   - Make the first screen after sign-in, in the app shell, role-aware.
   - Firm roles see outstanding and overdue totals per client and the count of expenses awaiting review.
   - A client user sees only their own invoices and expenses.
   - Use `router.refresh()` after mutations.
   - *Verify:* a Playwright test signs in as each role and asserts what is and is not visible, and the screen passes the axe and 375px checks.

8. **Public API and CSV export.**
   - Add under `app/api/v1` and register in `app/api/v1/openapi.ts`, reusing the zod schemas from the UI:
     - `GET` and `POST` for `clients`, `invoices` and `expenses`
     - `POST /invoices/{id}/send`
   - Authenticate these with API keys.
   - Add CSV export of invoices and expenses through `lib/export.ts`.
   - *Verify:* `check:openapi` passes with the regenerated `public/openapi.json` committed, and `tests/export` proves an export contains no other organisation's rows and no soft-deleted rows.

9. **Messages, analytics and stories.**
   - Put all new user-facing text in `messages/<locale>.json` for every configured locale.
   - Format money and dates with next-intl formatters.
   - Declare these events in `lib/analytics-events.ts`, with ids and enums only:
     - `client_created`
     - `invoice_created`
     - `invoice_sent`
     - `invoice_paid`
     - `expense_submitted`
     - `expense_reviewed`
   - Add any new primitive with the shadcn CLI, and give it a story.
   - *Verify:* `check:lint`, `check:storybook`, `check:a11y` and `check:responsive` pass.

## Do not

- Do not exempt client users from seat counting or change how seats are derived. The decision is that quantity equals active members. If client users should be free, stop and use the `revisit-decision` skill.
- Do not use Stripe for anything except the firm's own subscription. Collecting invoice payments online is out of the MVP; "paid" is marked by hand.
- Do not add realtime, polling, background workers or in-process schedulers. This rules out automatic overdue reminders and recurring invoices for now.
- Do not add a trial period, expiry dates on plans, a waitlist or invite-only signup, social sign-in, or moderation tables.
- Do not hard-delete domain rows, write a query without `withTenant()`, or write an ad hoc export.
- Do not store receipts on the filesystem or in `public/`, or serve them by a permanent public URL.
- Do not server-render or expose product data on public routes; invoices are viewed only behind login.
- Do not add a dependency (for example a PDF renderer) without recording why in `DECISIONS.md`. PDF invoices are not part of this MVP.
- Do not put client names, emails, invoice descriptions or amounts typed as free text into analytics properties.
- Do not edit an existing file under `drizzle/`, weaken a check or hook, or work around any recorded decision.

## Done when

- `npm run check` exits zero with every `check:*` script running unmodified, and the regenerated `public/openapi.json` and `app/tokens.css` are committed.
- Each of steps 1 to 9 has the tests named in its *Verify* line, and they pass.
- A firm owner can complete this path in the Playwright suite, in desktop and phone viewports:
  1. Sign up and create a client.
  2. Invite a client user.
  3. Create and send an invoice, then mark it paid.
  4. Approve an expense that the client user submitted with a receipt.
  5. Export invoices as CSV.
- Every new mutation is covered by the audit test, every new table by the tenancy and soft-delete tests, and every new action by an authz test.
- No new path has been added to the i18n exemptions in `config/eslint/i18next.mjs`.
- Any deviation or open question (seat counting for client users, retention period) is raised through `revisit-decision` or noted in `DECISIONS.md`, not decided silently in code.
