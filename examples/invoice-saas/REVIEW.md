# Review: invoice-saas

Idea: *invoicing and expense tracking for small accounting firms and their clients*. Persona: a
B2B SaaS founder taking nearly every recommended answer. The heavy path. Run on 2026-11-16 with
Claude attached, `--answers answers.json --depth thorough --no-scaffold --no-install`, again
on 2026-11-17 after F1 to F4 were fixed, and on 2026-11-28 after F5 and F6 with
`pm.audience=public` added to the answer file (it implies nothing); the documents in this folder
are from that sixth run.

Result: 39 decisions, all 39 answered. 27 checks (26 in the first run), 6 hooks, 8 denials,
120 files (122). Finding ids are defined in `../README.md`.

## 1. Answer fidelity

Pass. All 39 answers recorded as given. Seat pricing implies teams and teams implies roles; both
were also answered with the same values, so no implied status and no conflict appears, which is
correct.

## 2. Enforcement fidelity

Pass both ways: 53 rules, 23 decision checks, 6 hooks, 8 denials, 103 decision files (the new
`db/dialect.ts`). Hooks:
protect-gates, protect-secrets, safe-shell, no-edit-migrations (`do.migrations=on-deploy`),
no-verify (`do.precommit=husky`), stop-check blocking. No `"use client"` hook because rendering is
`spa`; right.

## 3. Build prompt

First run: the template (F1). Second run: the model's, 8,746 bytes. It starts with "get the
baseline green", adds the domain schema, then permissions before any UI, then clients, invoices,
expenses with receipts, plan limits, exports and the public API. The "Do not" list is the
decisions read back correctly: no client portal because "every member is a billed seat, so that
needs the `revisit-decision` skill first", no polling or sockets, no limit check outside the
entitlements module, no hard delete outside the purge route, no retention period ("flag it to the
owner, particularly for financial records"), no dependency without a `DECISIONS.md` entry. It
contradicts no decision and invents no feature a decision ruled out.

## 4. Technical judgment

- **The npm audit gate was gone (F2, fixed).** First run: `check:audit` was
  `vitest run tests/audit`, because the always-on `npm audit` check and the `ad.audit=log` check
  shared the name and the plan kept the last one, with no conflict recorded. Second run:
  `check:audit` is `npm audit --audit-level=high` and the audit-log test is `check:audit-log`.
- **The blocking Stop hook ran 27 checks (F8, fixed).** Five Playwright suites (`auth`, `admin`,
  `a11y`, `responsive`, `e2e`), a Storybook build, an OpenAPI regenerate-and-lint, and
  `tokens-current`, on every turn end. Seventh run: the five suites, the Storybook build and
  `npm audit` are marked slow, so the hook runs `check:fast` with the other 20 and leaves those
  7 to `npm run check` and CI (`docs/decisions.md` D19).
- **Everything else composes.** Exports and API keys both say they use the tenant scope; previews
  get their own database URL; migrations on deploy come with the expand-then-contract rule and a
  hook that refuses edits under `drizzle/`; impersonation is time-boxed and refuses billing.
  Vercel and `pe.realtime=none` agree. The `pe.i18n=multi` note about the starter page is honest.
- **Recommended answers fit this idea.** This is the product the bank was designed around.

## 5. Bank gaps

- Money the product moves for its customers versus money the product charges. `pm.pricing`
  covers Stripe for the firm's subscription; invoicing also means collecting from the firm's
  clients (Stripe Connect or similar). Nothing asks.
- Generated documents (PDF invoices, numbering, tax rates, currencies). The model-written prompt
  had to decide these alone.
- Client contacts as a second audience inside a tenant. The roles option has owner, admin and
  member; the model mapped "member" to the client, which works but is a convention nothing enforces.

## 6. Full offline scaffold

Run on 2026-11-17 after F14 to F16 were fixed, with the same answers and `--offline`, with
create-next-app and `npm install`, then every `check:*` script by hand. 26 of 27 pass: types,
lint (the i18n literal-string rule now exempts the admin pages, consent and impersonation banners
and the starter page, F16), format, unit, secrets, client-bundle, billing, privacy, authz,
audit-log, admin, impersonation, export, soft-delete, tokens, tokens-current, a11y, responsive,
storybook, auth, tenancy, migrations, uploads, openapi (F14), ci-config and e2e. The one failure
is `check:audit` (F13; fixed on 2026-11-29 with the Vitest `^5` pin, D20, not re-run on this
scaffold). Three of those passes needed a second try: unit, authz and tenancy failed
on the first scaffold because the new `db/dialect.ts` imported the database client at module
load, which made every schema file require `lib/env.ts`; the client is now imported lazily, and
the three suites passed once the fixed file was dropped into this scaffold (D16).

## Verdict

The best fit in the set, with one serious engine bug exposed (F2) and the clearest measurement of
the Stop hook's cost.
