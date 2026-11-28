# Review: clinic-booking

Idea: *appointment booking for a physiotherapy clinic with three therapists and a receptionist*.
Persona: a contractor building for one clinic that will become several; health data, so GDPR,
audit, self-hosting, invite-only staff. Two deliberate probes. Run on 2026-11-16 with Claude
attached, `--answers answers.json --depth thorough --no-scaffold --no-install`, again on
2026-11-17 after F1 to F4 were fixed, and on 2026-11-28 after F5 and F6 with `pm.audience=public`
added to the answer file (it implies nothing); the documents in this folder are from that sixth run.

Result: 39 decisions, all 39 answered, no conflict (one in the first two runs, see section 1).
24 checks (23 in the first run), 6 hooks, 8 denials, 102 files (105). Finding ids are defined in
`../README.md`.

## 1. Answer fidelity

Pass, and the first probe behaved well. `ad.roles=permissions` was answered before
`pe.tenancy=teams`, which implies `ad.roles=roles`. In the first two runs the explicit answer was
kept and `DECISIONS.md` had a Conflicts section: "`ad.roles`: kept `permissions`, `pe.tenancy`
implied `roles`." The right outcome in the right place, but a false alarm (F7): fine-grained
permissions satisfy what teams need from roles. Since 2026-11-26 the implication `accepts`
`permissions`, and the run records no conflict.

## 2. Enforcement fidelity

Pass both ways: 48 rules, 20 decision checks, 6 hooks, 8 denials, 85 decision files. Hooks:
the three always-on, no-client-in-public (`ssr`), no-verify (`husky`), stop-check blocking.
No migrations hook, correctly, since migrations are manual.

## 3. Build prompt

First run: the template (F1). Second run: the model's, 10,471 bytes. It resolves the second probe
the same way the 2026-11-16 comparison prompt did: "the MVP is a staff-only tool: patients are
records in the system, not users of it", so no patient accounts, no self-booking page, no
unauthenticated mutation. It seeds the permissions and three roles before building any screen,
makes the calendar live over the SSE route, forbids reminder emails because "they need a scheduler
the MVP does not yet depend on", and labels its own scope cuts honestly ("no clinical notes in this
version; this is an MVP scope limit, not a recorded decision"). Step 9 covers the main flows with
Playwright, which is right for `do.testing=unit-e2e`. No contradiction with any decision.

## 4. Technical judgment

- **The npm audit gate was gone (F2, fixed).** `check:audit` is `npm audit` again and the
  audit-log test is `check:audit-log`.
- **The blocking Stop hook built a Docker image every turn (F8, fixed).** `check:image` is
  `docker build -t app:check .`, plus four Playwright suites and `check:e2e`; 24 checks in all.
  Seventh run: those 6, with `npm audit`, are marked slow; the hook runs the other 17 as
  `check:fast` (`docs/decisions.md` D19).
- **Two audiences, one signup answer (bank gap).** Staff are invited; patients book. The bank
  can only say "invite", so a patient-facing booking flow has to be a guest flow, which the
  model-written prompt worked out and the template could not.
- **Health data is more than GDPR.** Special-category data wants access logging on reads, not
  only on writes, encryption at rest, and a retention policy. The audit option logs mutations.
  Docker hosting is the only lever for residency and it was chosen as a proxy.
- **The rest fits.** Flat pricing with a time trial, fine-grained permissions for receptionist,
  therapist and owner, SSE instead of sockets on a container, Radix primitives for a brand guide,
  AA accessibility for patients on phones, Sentry, Renovate.

## 5. Bank gaps

- Who the users are: staff, customers, or both, with separate signup rules.
- Data sensitivity (health, finance, children) driving read audit, encryption and retention.
- Scheduling: time zones, calendars, reminders by SMS or email. The core of this product.
- Backups and restore drills for a self-hosted database.

## Verdict

The resolver handled the deliberate conflict exactly as documented, and since F7 was fixed it no
longer calls it one. The product-level gaps are the
bank's, and the model-written prompt papered over them well, which is what it is for.
