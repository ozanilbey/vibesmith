# Build prompt for invoice-saas

Before anything else, read `CLAUDE.md` and `DECISIONS.md` in this repository. They record decisions
that were made deliberately. If a step below seems to require deviating from one, stop and ask
(the `revisit-decision` skill is the way to change one) instead of working around it. Hooks in
`.claude/settings.json` will refuse some deviations outright. Run `npm run check` before declaring any step done.

## Goal

Build the first usable version of invoice-saas: an accounting firm signs up, adds its clients, and records invoices and expenses for each client, with receipts attached and data exportable. The scaffold already carries auth, tenancy, billing, audit and the checks, so the job is to add the domain on top of it without bending any recorded decision.

## What exists already

Read `DECISIONS.md` and `CLAUDE.md` before writing code. `CLAUDE.md` holds the rules and is not repeated here. The decisions give you the following.

- **Tenancy and access:**
  - An organisation is an accounting firm, and its staff are members with roles (owner, admin, member).
  - Every domain table carries `organisation_id`, and queries go through `withTenant()`.
  - Sign-in is Better Auth email and password, with open signup.
- **Billing:**
  - Stripe per-seat subscriptions, with quantity equal to active members.
  - There is a free plan with low limits and no expiring trial.
  - Limits are read only through `lib/billing/entitlements.ts`.
- **Data:**
  - Postgres with Drizzle, and committed migrations that run on deploy.
  - Deletion is soft, with a 30-day window, `withLive()` and a purge route.
  - Uploads go to S3-compatible storage through signed URLs.
- **Administration:**
  - `authorize()` and `audit()` are called on every mutation.
  - Admin pages live under `app/(admin)`.
  - Impersonation is audited and limited to 30 minutes.
  - CSV export goes through `lib/export.ts`.
  - Feature flags are database-backed.
- **Product surface:**
  - The app is client-rendered behind login in `app/(app)`; only marketing and auth pages are public.
  - There is no realtime.
  - The interface is multi-language through next-intl.
  - The public REST API lives under `app/api/v1`, with API keys and a generated OpenAPI document.
- **Design:**
  - shadcn/ui primitives, with a story for each in Storybook.
  - Colours and other design values come from `design/tokens.json`.
  - Light and dark themes follow the system.
  - One typeface, loaded through next/font.
  - WCAG AA and mobile-first layouts.
- **Operations:**
  - Hosting is Vercel, serverless only, with per-PR previews on a preview database.
  - Sentry and pino handle errors and logs.
  - Resend sends email and is logged in development.
  - PostHog runs behind consent, with GDPR export and deletion.
- **Enforcement:**
  - GitHub Actions runs `npm run check`.
  - Husky runs the fast checks before each commit.
  - A Stop hook refuses to end a turn while a check fails.
  - Hooks protect the gates, secrets and applied migrations.

## Build this first

1. **Get the baseline green.**
   - Run `npm run check` and fix what the scaffold leaves open: rewrite the starter `app/page.tsx` with next-intl messages, wrap `next.config.ts` with `createNextIntlPlugin`, and add the locale middleware described in `i18n/request.ts`.
   - Verify: `npm run check` passes before any domain code exists.

2. **Add the domain schema.**
   - Create `clients`, `invoices`, `invoice_lines` and `expenses` in `db/schema`, each with `organisation_id` and `deleted_at`.
   - Store money as integer minor units plus an ISO currency code.
   - Give invoices a status enum (`draft`, `sent`, `paid`, `void`) and a number that is sequential per organisation.
   - Give expenses a category enum, a date, an optional receipt object key and a `client_id`.
   - Generate the migration in the same commit.
   - Verify: `check:migrations` and `check:soft-delete` pass, and `tests/tenancy` has an isolation case for each new table.

3. **Add the permissions.**
   - Add `client.*`, `invoice.*` and `expense.*` actions to the table in `lib/authz.ts`.
   - Members create and edit clients, invoices and expenses.
   - Only admins and owners delete, restore, void or export.
   - Verify: `tests/authz` proves each role is refused what it should be refused.

4. **Build clients.**
   - Add server actions for create, edit, soft-delete and restore.
   - Add a list page and a detail page under `app/(app)`; the detail page shows the client's outstanding invoice total and expense total.
   - Verify: a Playwright test creates a client, deletes it, restores it and sees it again, and the audit test finds a row for every action.

5. **Build invoices.**
   - Add a draft editor with line items (description, quantity, unit price, tax rate).
   - Compute totals on the server from zod schemas that the API will share.
   - Allow only these transitions: draft to sent, sent to paid, and draft or sent to void.
   - Sending emails the invoice through `send()` with a React Email template in `emails/`.
   - Verify: unit tests cover totals and refuse illegal transitions, and a Playwright test creates, sends and marks an invoice paid, with the email logged in development.

6. **Build expenses with receipts.**
   - Add create, edit and soft-delete for expenses against a client.
   - Receipt upload is optional and goes through `lib/storage.ts`.
   - Extend `lib/upload-policy.ts` to allow PDF, JPEG and PNG up to a stated size limit.
   - Verify: `tests/uploads` rejects a disallowed type and an oversized file, and a Playwright test records an expense with a receipt.

7. **Set plan limits.**
   - Define the free and paid plans in the plans file with limits on seats and active clients.
   - The numbers are placeholders: record them under `pm.pricing` in `DECISIONS.md` for the owner to confirm.
   - Enforce both limits in the invite action and the create-client action.
   - Verify: `tests/billing` shows that an over-limit invite and an over-limit client are refused server-side on the free plan and allowed on the paid plan.

8. **Add exports and the public API.**
   - Add CSV export of clients, invoices and expenses through `lib/export.ts`.
   - Add `GET` and `POST` endpoints for the same three entities under `app/api/v1`, authenticated by API key and registered in `app/api/v1/openapi.ts`.
   - Verify: `tests/export` proves no other tenant's rows appear, an API test proves a key from one organisation cannot read another's invoice, and `check:openapi` passes.

9. **Close the loop.**
   - Declare analytics events in `lib/analytics-events.ts` with ids and enums only (client created, invoice sent, invoice paid, expense recorded).
   - List every new table holding personal data in `lib/account-deletion.ts`.
   - Make sure the purge route covers the new tables.
   - Add stories for any new primitive.
   - Put all text in `messages/<locale>.json` for every configured locale.
   - Verify: `check:privacy`, `check:a11y`, `check:responsive` and `check:storybook` pass with the new pages included.

## Do not

- Do not give client contacts their own logins or a client portal in this version. Every member is a billed seat, so that needs the `revisit-decision` skill first.
- Do not add polling, sockets, background workers or in-process schedulers. Use `router.refresh()` after mutations.
- Do not add a time-limited trial, usage-based billing or any limit check outside the entitlements module.
- Do not write receipts or generated files to the filesystem or `public/`.
- Do not hard-delete invoices, expenses or clients outside the purge route.
- Do not add social sign-in, moderation features or server-rendered, indexable product pages.
- Do not pick a data retention period. It is undecided in `DECISIONS.md`; flag it to the owner, particularly for financial records.
- Do not add a dependency (for example a PDF library) without recording why in `DECISIONS.md`.
- Do not edit an applied migration, weaken a check or bypass a hook.

## Done when

- `npm run check` passes locally and in CI with every step above merged, and no check, hook or test has been skipped or loosened.
- A new user can complete the whole flow in the browser at 375px and on desktop, in each configured locale:
  1. sign up and create a firm;
  2. add a client;
  3. create and send an invoice, then mark it paid;
  4. record an expense with a receipt;
  5. export the data as CSV.
- Each of those flows has a Playwright test.
- Each new table has tenancy, soft-delete and audit coverage.
- Each new mutation appears in the permission table with a test.
- `public/openapi.json` is regenerated and committed.
- `DECISIONS.md` records the plan limits, the upload size limit and any added dependency.
