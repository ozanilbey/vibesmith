# Review: clinic-booking

Idea: *appointment booking for a physiotherapy clinic with three therapists and a receptionist*.
Persona: a contractor building for one clinic that will become several; health data, so GDPR,
audit, self-hosting, invite-only staff. Two deliberate probes. Run on 2026-11-16 with Claude
attached, `--answers answers.json --depth thorough --no-scaffold --no-install`.

Result: 38 decisions, all 38 answered, 1 conflict recorded. 23 checks, 6 hooks, 8 denials,
104 files. Finding ids are defined in `../README.md`.

## 1. Answer fidelity

Pass, and the first probe behaved well. `ad.roles=permissions` was answered before
`pe.tenancy=teams`, which implies `ad.roles=roles`. The explicit answer was kept and
`DECISIONS.md` has a Conflicts section: "`ad.roles`: kept `permissions`, `pe.tenancy` implied
`roles`." That is the right outcome recorded in the right place. The conflict itself is a false
alarm (F7): fine-grained permissions satisfy what teams need from roles.

## 2. Enforcement fidelity

Pass both ways: 48 rules, 20 decision checks, 6 hooks, 8 denials, 84 decision files. Hooks:
the three always-on, no-client-in-public (`ssr`), no-verify (`husky`), stop-check blocking.
No migrations hook, correctly, since migrations are manual.

## 3. Build prompt

Template (F1). The model-written version (`BUILD_PROMPT.model.md`) resolved the second probe
correctly: "signup is invite-only, so patients are records managed by staff. Do not add patient
accounts". It designed a sensible schema (exclusion constraint against double booking, clinic time
zone on the organisation, no clinical notes in the MVP), gated booking on the trial through the
entitlements module, used the SSE route for the live schedule, and noted that `check:image` needs
Docker running. It also listed what remains for a person: retention period, branch protection,
the Renovate app, the Stripe, Resend and Sentry secrets. No contradiction with any decision.

## 4. Technical judgment

- **The npm audit gate is gone (F2)**, as in every project with `ad.audit=log`.
- **The blocking Stop hook builds a Docker image every turn (F8).** `check:image` is
  `docker build -t app:check .`, plus three Playwright suites and `check:e2e`.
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

The resolver handled the deliberate conflict exactly as documented. The product-level gaps are the
bank's, and the model-written prompt papered over them well, which is what it is for.
