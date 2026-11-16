<!-- Model-written build prompt, generated 2026-11-16 by sending the same prompt the CLI builds to claude -p over stdin.
     The CLI's own BUILD_PROMPT.md in this folder is the offline template because the adapter's call fails; see REVIEW.md. -->

# Build prompt: invoice-saas MVP

## Goal

Build the first usable version of invoice-saas: a small accounting firm signs up, adds its clients, issues invoices to them, and collects and approves the expenses those clients submit with receipts. The MVP is finished when a firm and one of its client contacts can complete that loop end to end inside one tenant, with every gate in the scaffold still green.

## What exists already

The scaffold is generated and its decisions are recorded in `DECISIONS.md`. Read it and `CLAUDE.md` before writing code; the rules are in `CLAUDE.md` and are not repeated here. In summary:

- **Stack:** Next.js on Vercel (serverless only), Drizzle over Postgres with committed migrations that run on deploy, and local Postgres via docker compose.
- **Access:** Better Auth with email and password, open signup, and rate-limited auth endpoints.
- **Tenancy and roles:** organisations and memberships, with an active organisation in the session and a tenant scope on every query. Roles are owner, admin and member, checked through `authorize()`.
- **Billing:** Stripe per-seat subscriptions with quantity equal to active members, plus a free plan that never expires. Limits are read only through the entitlements module.
- **Administration:** audit log, built-in internal admin pages under `app/(admin)`, 30-minute audited impersonation, streaming CSV export, and soft delete with a 30-day purge.
- **Product plumbing:** S3-compatible uploads through signed URLs, Resend with React Email templates, PostHog behind consent, database-backed feature flags, and GDPR export and deletion endpoints.
- **Interface:** shadcn/ui primitives, a tokens file that generates the CSS variables, light and dark themes, one typeface through next/font, WCAG AA, mobile-first layouts, and Storybook.
- **Surface:** the app is client rendered behind login under `app/(app)`; only marketing and auth pages are public. Text goes through next-intl with locale-prefixed routes. A versioned REST API under `app/api/v1` uses API keys and a generated OpenAPI document. There is no realtime.
- **Enforcement:** `npm run check` runs in GitHub Actions, in the husky pre-commit hook and in a Stop hook that blocks. Sentry and pino handle errors and logs, PRs get preview deploys on a separate preview database, and Renovate opens update PRs.

## Build this first

1. **Get a green baseline.**
   - Finish the i18n wiring noted under `pe.i18n`: wrap `next.config.ts` with `createNextIntlPlugin` and add the locale middleware.
   - Replace the starter `app/page.tsx` with a short marketing page built from messages, with sign-up and sign-in links.
   - *Verify:* `npm run check` passes before any domain work starts.

2. **Add the domain schema in `db/schema`.**
   - Tables: `clients` (a firm's customer businesses), `invoices`, `invoice_lines` and `expenses`. Every table carries `organisation_id` and `deleted_at`.
   - Add a nullable `client_id` on memberships, so a client contact can be tied to one client.
   - Store money as integer minor units plus an ISO currency code.
   - Invoice numbers are sequential and unique per organisation.
   - Invoice status is `draft | sent | paid | void`; expense status is `submitted | approved | rejected`.
   - Generate the migration in the same commit.
   - *Verify:* each new table has a case in `tests/tenancy`, and `check:migrations`, `check:tenancy` and `check:soft-delete` pass.

3. **Define the permissions before any UI.**
   - Add the actions to the permission table in `lib/authz.ts`:
     - **owner** (firm principal): everything, including billing.
     - **admin** (firm staff): manage clients, invoices, expense approval and invites.
     - **member** (client contact): read the invoices of their own client; create and read expenses for their own client; nothing else.
   - *Verify:* `tests/authz` proves each role is refused what it should be, including a member reading another client's invoice in the same organisation.

4. **Build plans, clients and invitations.**
   - Fill the plans file with a free plan (starting values: 2 seats, 3 clients) and one paid per-seat plan, monthly and yearly.
   - Build client create, edit and soft delete.
   - Build an email invite, sent through a template in `emails/`, that adds a firm colleague or a client contact.
   - Build the upgrade path through Stripe checkout and the webhook.
   - *Verify:* `tests/billing` proves an over-limit invite and an over-limit client are refused on the server at the free-to-paid boundary, and that a membership change syncs the seat quantity.

5. **Build invoices.**
   - Firm staff create a draft for a client with line items (description, quantity, unit price, tax rate), and totals are computed on the server.
   - They can edit it while it is a draft, send it, mark it paid, or void it.
   - Sending emails the client's contacts and sets the status to `sent`.
   - A sent invoice is immutable apart from status changes.
   - Client contacts get a read-only list and detail view of their own invoices.
   - *Verify:* unit tests cover the totals and the allowed status transitions, and `check:audit` passes with every invoice action writing an audit row.

6. **Build expenses with receipts.**
   - A client contact submits an expense: date, amount, a category from a fixed enum, an optional note and a receipt file.
   - Receipts go through `lib/storage.ts` with an upload policy of PDF, JPEG or PNG and a size cap.
   - Firm staff see a per-client queue and approve or reject each expense with a reason.
   - *Verify:* `tests/uploads` rejects a disallowed type and an oversized file, and a member cannot fetch a signed URL for another client's receipt.

7. **Build the overview and exports.**
   - The app home for firm staff shows, per client, the outstanding invoice total and the count of expenses awaiting review.
   - Invoice and expense lists can be filtered by client, status and date range.
   - Add CSV export of invoices and of expenses through `lib/export.ts`.
   - *Verify:* `tests/export` proves an export never contains another tenant's rows and writes an audit row.

8. **Expose the public API.**
   - Under `app/api/v1`, add list and read for clients, invoices and expenses, plus create for invoices and expenses.
   - Authenticate with API keys and reuse the same zod schemas as the UI.
   - Register every endpoint in `app/api/v1/openapi.ts`.
   - Add a settings page where owners create and revoke keys.
   - *Verify:* `check:openapi` passes with the regenerated document committed, and a key from one organisation gets nothing from another.

9. **Close the loop on flows and privacy.**
   - Add Playwright tests for each flow, in desktop and phone viewports: sign up and create a firm; add a client and invite a contact; create and send an invoice; submit an expense with a receipt and approve it; export a CSV.
   - List every new table that holds personal data in `lib/account-deletion.ts`.
   - Declare the analytics events (ids and enums only) for invoice sent, expense submitted and expense reviewed.
   - Add a story for any new `components/ui` primitive.
   - *Verify:* `check:e2e`, `check:a11y`, `check:responsive`, `check:privacy` and `check:storybook` pass.

## Do not

- Do not add polling, sockets or live updates to the invoice or expense lists; refresh after mutations.
- Do not add background workers or long-lived processes. The 30-day purge and any scheduled work use the platform's cron.
- Do not build social sign-in, a time-limited trial, an invite-only gate or a waitlist. Signup is open with email and password, and the free plan does not expire.
- Do not make invoices, client pages or any app content public or indexable, and do not add sharing by public link. Content stays inside the team, and no moderation is needed.
- Do not hard-delete clients, invoices or expenses outside the purge job, and do not store receipts on the filesystem or in `public/`.
- Do not write a one-off export query, an unscoped query, or a mutation without `authorize()` and `audit()`.
- Do not hardcode interface strings, raw colour values or font links.
- Do not let impersonation perform billing or credential changes, or extend its 30 minutes.
- Do not edit an existing migration, bypass the pre-commit hook, or weaken a check or hook. To change a decision, use the `revisit-decision` skill.
- Do not invent a data retention period. It is undecided and belongs to a person, as do branch protection and installing the Renovate app.

## Done when

- `npm run check` passes in full on a clean checkout, with no check, hook or test skipped or loosened.
- All of steps 1 to 9 are verified as written, and each of the five flows in step 9 has a passing Playwright test in both viewports.
- A firm owner on the free plan can sign up, add a client, invite a contact, send an invoice and approve a submitted expense. A client contact sees only their own client's data. A second organisation sees none of it.
- The generated migration, `public/openapi.json` and `app/tokens.css` are committed and current.
- Any dependency you added is recorded with its reason in `DECISIONS.md`, and no decision was changed outside the `revisit-decision` skill.
