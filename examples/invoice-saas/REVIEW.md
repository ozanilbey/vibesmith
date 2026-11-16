# Review: invoice-saas

Idea: *invoicing and expense tracking for small accounting firms and their clients*. Persona: a
B2B SaaS founder taking nearly every recommended answer. The heavy path. Run on 2026-11-16 with
Claude attached, `--answers answers.json --depth thorough --no-scaffold --no-install`.

Result: 38 decisions, all 38 answered. 26 checks, 6 hooks, 8 denials, 121 files. Finding ids are
defined in `../README.md`.

## 1. Answer fidelity

Pass. All 38 answers recorded as given. Seat pricing implies teams and teams implies roles; both
were also answered with the same values, so no implied status and no conflict appears, which is
correct.

## 2. Enforcement fidelity

Pass both ways: 53 rules, 23 decision checks, 6 hooks, 8 denials, 102 decision files. Hooks:
protect-gates, protect-secrets, safe-shell, no-edit-migrations (`do.migrations=on-deploy`),
no-verify (`do.precommit=husky`), stop-check blocking. No `"use client"` hook because rendering is
`spa`; right.

## 3. Build prompt

Template (F1). The model-written version (`BUILD_PROMPT.model.md`) is the strongest of the five:
it designs the domain (clients, invoices, invoice lines, expenses, money as integer minor units,
sequential invoice numbers per organisation), maps the three roles to firm owner, firm staff and
client contact, orders the work so permissions come before UI, and ends with "do not invent a data
retention period", picking up the note the GDPR option left in `DECISIONS.md`. It contradicts no
decision and invents no feature that a decision ruled out.

## 4. Technical judgment

- **The npm audit gate is gone (F2).** `check:audit` is `vitest run tests/audit` here. The
  security domain's always-on `check:audit` (`npm audit --audit-level=high`) and the
  `ad.audit=log` check share the name, and the plan keeps the last one. `DECISIONS.md` records no
  conflict. Every project that answers yes to an audit log silently loses the vulnerability gate.
- **The blocking Stop hook runs 26 checks (F8).** Five Playwright suites (`auth`, `admin`,
  `a11y`, `responsive`, `e2e`), a Storybook build, an OpenAPI regenerate-and-lint, and
  `tokens-current`. Every turn end pays for all of it. This is the open question in
  `docs/decisions.md` D10, now with a number.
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

## Verdict

The best fit in the set, with one serious engine bug exposed (F2) and the clearest measurement of
the Stop hook's cost.
