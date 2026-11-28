# Build prompt for invoice-saas

Before anything else, read `CLAUDE.md` and `DECISIONS.md` in this repository. They record decisions
that were made deliberately. If a step below seems to require deviating from one, stop and ask
(the `revisit-decision` skill is the way to change one) instead of working around it. Hooks in
`.claude/settings.json` will refuse some deviations outright. Run `npm run check` before declaring any step done.

## Goal

Build the first usable version of invoice-saas: an accounting firm signs up, adds its clients, issues invoices to them, and tracks expenses with receipts, with each firm's data isolated from every other firm. Clients can sign in to see their own invoices and submit their own expenses, and nothing else.

## What exists already

The scaffold is in place and passes its own checks. Read `CLAUDE.md` and `DECISIONS.md` before writing code; the rules are not repeated here. In summary:

- **Product:** a public product with open signup. Pricing is per seat through Stripe subscriptions, with a free plan that has low limits and never expires. Limits are read only through `lib/billing/entitlements.ts`.
- **Tenancy and access:** each firm is an organisation with memberships. Roles go through `authorize()` in `lib/authz.ts`, every mutation writes an audit row, and deletes are soft with a 30-day window.
- **Admin:** built-in pages under `app/(admin)` with a users list, database-backed feature flags, and audited 30-minute impersonation.
- **Stack:**
  - Next.js with a client-rendered app under `app/(app)`, not indexed.
  - Better Auth with email and password.
  - Drizzle over Postgres.
  - S3-compatible uploads through signed URLs.
  - Resend for email.
  - PostHog behind a consent banner.
  - next-intl with locale-prefixed routes.
- **Public API:** versioned REST under `app/api/v1`, authenticated with API keys, with a generated OpenAPI document.
- **Privacy:** GDPR export and deletion endpoints exist. The retention period is still undecided; leave it for the owner to record.
- **Design:** shadcn/ui primitives, tokens from `design/tokens.json`, light and dark themes, one next/font typeface, WCAG AA, mobile-first, and Storybook.
- **Operations:**
  - Vercel (serverless), with per-PR previews on a shared preview database.
  - GitHub Actions running `npm run check`.
  - Migrations applied on deploy.
  - Sentry and pino for errors and logs.
  - husky pre-commit.
  - A Stop hook that blocks while `npm run check:fast` fails.
  - Vitest and Playwright.
  - Renovate.

## Build this first

1. **Finish the i18n wiring.**
   - Wrap `next.config.ts` with `createNextIntlPlugin` and add the locale middleware as described in `i18n/request.ts`, composing it with the existing `middleware.ts` so security headers and auth rate limiting stay intact.
   - Verify: the starter page loads under a locale prefix and `check:auth` still passes.

2. **Add the domain schema.**
   - In `db/schema`, add `clients`, `invoices`, `invoice_lines` and `expenses`, each with `organisation_id` and `deleted_at`.
   - `clients` holds the firm's customers: name, billing email, address, tax id.
   - `invoices` has a per-organisation sequential number, a client, issue and due dates, a currency, and a status of `draft`, `sent`, `paid` or `void`.
   - `expenses` has a client, date, category, amount, currency and an optional receipt key.
   - Store money as integer minor units, never floats.
   - Generate the migration with `npm run db:generate`.
   - Verify: `check:migrations`, `check:soft-delete`, and a new isolation case per table in `tests/tenancy`.

3. **Define permissions before any UI.**
   - Add a `client` role alongside owner, admin and member, linked to one client record.
   - Add the actions to the permission table in `lib/authz.ts`: `client.*`, `invoice.*`, `expense.*`, `invoice.send`, `export.*`.
   - Firm staff manage everything in their organisation.
   - A `client` member may only read invoices addressed to their client record and create or read expenses for it.
   - Verify: `tests/authz` proves each role is refused what it should be, including a client reading another client's invoice in the same firm.

4. **Build clients and invoices.**
   - Write server actions for client CRUD and for creating and editing invoices with line items. Totals are computed on the server.
   - Status transitions are draft → sent → paid, plus void. Payment is recorded manually by staff.
   - Each action parses input with zod, then uses `authorize()`, `withTenant()`, `withLive()` and `audit()`.
   - Build the list and detail screens under `app/(app)` from `components/ui` primitives. All text goes through messages for every locale in `messages/`.
   - Verify: `check:audit-log` passes, and a Playwright test creates a client, drafts an invoice and marks it paid.

5. **Build expenses with receipt uploads.**
   - Write expense create, edit and delete actions, with receipts uploaded through `lib/storage.ts` signed URLs.
   - Restrict receipts to PDF, JPEG and PNG, with a size cap, in `lib/upload-policy.ts`.
   - Verify: `check:uploads` includes a rejected disallowed type, and a Playwright test logs an expense with a receipt.

6. **Build invites and seat limits.**
   - Staff invite colleagues and client users by email, using a template in `emails/` sent through `send()`.
   - Define the free plan and the paid plan limits (seats, and a client-record cap on free) in the plans file.
   - Enforce them through entitlements in the invite and client-create actions, and sync the Stripe quantity in the same transaction as the membership change.
   - Client-role members count as seats, because the pricing decision bills active members. If that is wrong, use the `revisit-decision` skill; do not special-case it.
   - Verify: `check:billing` proves an over-limit invite is refused server-side and covers the free-to-paid boundary.

7. **Send invoices and add the client view.**
   - `invoice.send` emails the invoice to the client's billing email and sets the status to `sent`.
   - A signed-in client-role member sees only their invoices and their expenses.
   - Ship the client view behind a flag from `lib/flags.ts`.
   - Verify: a Playwright test signs in as a client user, sees their invoice and cannot open another client's URL.

8. **Add CSV export and the public API.**
   - Export invoices and expenses through `lib/export.ts`.
   - Add `clients`, `invoices` and `expenses` endpoints under `app/api/v1`, authenticated through `lib/api-keys.ts`, reusing the UI's zod schemas and registered in `app/api/v1/openapi.ts`.
   - Verify: `check:export` proves no cross-tenant rows, and `check:openapi` passes with the regenerated `public/openapi.json` committed.

9. **Close the privacy, analytics and quality loops.**
   - List the new tables holding personal data in `lib/account-deletion.ts` and include them in the account export.
   - Declare typed events such as `invoice_created`, `invoice_sent` and `expense_logged` in `lib/analytics-events.ts`, with ids and enums only.
   - Make sure the new screens pass axe and show no horizontal scroll at 375px.
   - Add a story for any new `components/ui` primitive.
   - Verify: `check:privacy`, `check:a11y`, `check:responsive` and `check:storybook`.

## Do not

- Do not add realtime, polling, sockets, background workers or in-memory state. Recurring invoices and scheduled reminders would need the platform's cron and are not in this MVP.
- Do not build server-rendered marketing or SEO pages, a time-limited trial, social sign-in, or moderation features.
- Do not query a domain table without `withTenant()` and `withLive()`, and do not hard-delete outside the purge route.
- Do not write an ad hoc export query, and do not store receipts on the filesystem or in `public/`.
- Do not read plan limits anywhere but the entitlements module, and do not let the UI decide a limit or a permission.
- Do not put email addresses, names, amounts, or invoice or expense text in analytics properties, and do not track before consent.
- Do not hardcode user-facing strings or raw colours, and do not load fonts through a link tag.
- Do not edit an existing migration, weaken a check or hook, commit with `--no-verify`, or add a dependency without recording why in `DECISIONS.md`.
- Do not invent a retention period, and do not work around a decision; use the `revisit-decision` skill.

## Done when

- `npm run check` passes in full, including the slow Playwright, Storybook and audit checks, with no check skipped or loosened.
- Every flow above has a Playwright test: sign up, create a client, issue and send an invoice, log an expense with a receipt, invite a member, client-user view, and CSV export.
- Every new table has a tenancy isolation case, and every new action has an authz test and an audit row.
- `public/openapi.json` and the generated migration are committed and current.
