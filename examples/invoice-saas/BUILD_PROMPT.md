# Build prompt for invoice-saas

Before anything else, read `CLAUDE.md` and `DECISIONS.md` in this repository. They record decisions
that were made deliberately. If a step below seems to require deviating from one, stop and ask
(the `revisit-decision` skill is the way to change one) instead of working around it. Hooks in
`.claude/settings.json` will refuse some deviations outright. Run `npm run check` before declaring any step done.

## Goal

Build the first usable version of invoice-saas: an accounting firm signs up, adds its clients, issues invoices to them and tracks expenses with receipts, with each client able to sign in and see only their own records. Every feature must sit inside the scaffold's tenancy, authorization, audit and billing structure, not beside it.

## What exists already

The scaffold is a Next.js app with every decision in `DECISIONS.md` wired in and the rules in `CLAUDE.md` enforced by checks and hooks. Read both before writing code; this prompt does not repeat them.

- **Product shape**: a public product with open signup and email/password sign-in (Better Auth). Nothing is rendered for search engines; product routes live in `app/(app)`.
- **Tenancy and roles**: organisations and memberships, with an active organisation in the session. An organisation is one accounting firm. `withTenant()`, `authorize()` and a role enum on membership are in place.
- **Billing**: per-seat Stripe subscriptions with quantity equal to active members, and a free plan with low limits that never expires. Limits are read only through the entitlements module.
- **Administration**: audit log, built-in admin pages, 30-minute audited impersonation, streaming CSV export, and soft delete with a 30-day purge route.
- **Data and files**: Postgres through Drizzle with committed migrations that run on deploy. Uploads go to S3-compatible storage through signed URLs with a server-side upload policy.
- **Interface**: shadcn/ui primitives, light and dark themes from `design/tokens.json`, one `next/font` typeface, WCAG AA, mobile-first, Storybook, and next-intl with locale-prefixed routes.
- **Public API**: versioned REST under `app/api/v1` with API keys and an OpenAPI document generated from the zod schemas.
- **Operations**: Vercel (serverless), GitHub Actions running `npm run check`, per-PR previews on a preview database, Sentry and pino, husky pre-commit, and a Stop hook that blocks while checks fail.
- **Other services**: PostHog behind consent, database feature flags, Resend email (logged in development), and GDPR export and deletion endpoints.

## Build this first

1. **Finish the i18n wiring.**
   - Wrap `next.config.ts` with `createNextIntlPlugin` and add the locale middleware, as described in `i18n/request.ts`.
   - Ship `messages/en.json` plus one second locale (`de` unless told otherwise).
   - Verify: `/en` and the second locale both render the starter page, and every new screen in later steps has no JSX string literals.

2. **Add the domain schema.**
   - Tables in `db/schema`: `clients`, `invoices`, `invoice_lines`, `expenses`. Each carries `organisation_id` and `deleted_at`.
   - Store money as integer minor units plus an ISO currency code, never as floats.
   - Invoices get a number that is sequential per organisation and a status of `draft`, `sent`, `paid` or `void`.
   - Expenses get a category enum, a date, an optional receipt object key and a status of `submitted`, `approved` or `rejected`.
   - Generate the migration with `npm run db:generate`.
   - Add a tenancy isolation case per table in `tests/tenancy`, and list any table holding personal data in `lib/account-deletion.ts`.
   - Verify: `check:migrations`, `check:tenancy`, `check:soft-delete` and `check:privacy` pass.

3. **Define the permissions.**
   - Add a `client` role to the membership role enum, linked to one `clients` row.
   - Add the actions for clients, invoices, expenses and exports to the permission table in `lib/authz.ts`.
   - Owner and admin manage everything in the firm, a member manages clients, invoices and expenses, and a client reads only their own invoices and submits and reads only their own expenses.
   - Verify: tests in `tests/authz` show each role is refused what it should be, including a client reading another client's invoice in the same firm.

4. **Build client management and invites.**
   - Firm staff can list, create, edit and soft-delete clients, and invite a client contact by email using a template in `emails/`.
   - The invite is checked against the seat limit through the entitlements module on the server.
   - Every active membership counts as a seat, as recorded in `pm.pricing`. If client contacts should not be billed, raise it with the `revisit-decision` skill; do not special-case it.
   - Set the free plan's seat and client-count limits in the plans file.
   - Verify: a `tests/billing` case refuses an over-limit invite and an over-limit client on the free plan, and the audit check sees an audit row for every action.

5. **Build invoices.**
   - Staff create a draft for a client, add line items (description, quantity, unit price, tax rate), and see totals computed on the server.
   - Sending assigns the number, emails the client and sets `sent`. Staff mark it `paid` or `void` manually. A sent invoice's lines are no longer editable.
   - Verify: unit tests cover totals and rounding, number sequencing per organisation, and refusal to edit a sent invoice. A Playwright test covers create, send and mark paid.

6. **Build expenses with receipts.**
   - Staff or a client contact records an expense and attaches a receipt through a signed URL.
   - The upload policy allows PDF, JPEG and PNG up to a fixed size.
   - Staff approve or reject the expense.
   - Verify: `check:uploads` includes a rejected disallowed type, a test shows a receipt URL is not issued for another tenant's expense, and a Playwright test covers submit and approve.

7. **Build the firm and client home screens.**
   - The firm view shows outstanding and overdue invoice totals and expenses awaiting approval, filterable by client.
   - The client view shows that client's own invoices and expenses.
   - Compose from `components/ui`, style for 375px first, and call `router.refresh()` after mutations.
   - Verify: `check:a11y`, `check:responsive` and `check:storybook` pass with these pages included.

8. **Add CSV export and the v1 API.**
   - Export invoices and expenses through `lib/export.ts`.
   - Add list, read and create endpoints for clients, invoices and expenses under `app/api/v1`, authenticated by API key and registered in `app/api/v1/openapi.ts` with the same zod schemas the UI uses.
   - Verify: `check:export` shows no other tenant's rows in an export, an API test refuses a key from another organisation, and `check:openapi` passes with the regenerated document committed.

9. **Declare the analytics events.**
   - Add events for client created, invoice sent, invoice paid, expense submitted and expense approved to `lib/analytics-events.ts`, with only ids and enums as properties.
   - Verify: the events are typed, sent through `track()`, and nothing fires before consent.

## Do not

- Do not add online payment of invoices. Stripe is only for the firm's own subscription, and invoices are marked paid by hand.
- Do not add a time-limited trial, social sign-in, a waitlist or invite-only signup.
- Do not add polling, sockets, background workers or anything that needs a long-lived process. PDF generation or scheduled reminders that need a queue are out of the MVP.
- Do not build public, indexable pages or server-render for SEO.
- Do not add moderation, reporting or any content shared across firms.
- Do not hard-delete domain rows, write an ad hoc export query, or write a query outside `withTenant()`.
- Do not invent a data retention period. It is undecided and belongs to the owner.
- Do not edit an existing file under `drizzle/`, weaken a check or hook, or add a dependency without recording why in `DECISIONS.md`.
- Do not work around a decision. Use the `revisit-decision` skill.

## Done when

- `npm run check` passes in full, with no check skipped, weakened or exempted. The Stop hook will not let the turn end otherwise.
- Every step above has the tests it names, and each user-facing flow has a Playwright test: sign up, add a client, invite a client contact, create and send an invoice, mark it paid, submit and approve an expense with a receipt, and export CSV.
- A firm owner can complete that whole path on a phone viewport in both locales, and a client contact signing in sees only their own invoices and expenses.
- The migration and the regenerated `public/openapi.json` are committed, and `DECISIONS.md` records any dependency added along the way.
