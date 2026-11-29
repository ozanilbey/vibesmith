# Review: ops-dashboard

Idea: *an internal live dispatch dashboard for a logistics company's operations team*. Persona:
an in-house team replacing a spreadsheet: internal, free, desktop, live. Two deliberate probes.
Run on 2026-11-16 with Claude attached, `--answers answers.json --depth thorough --no-scaffold --no-install`,
again on 2026-11-17 after F1 to F4 were fixed, and on 2026-11-28 after F5 and F6, with the answer
file now opening with `pm.audience=team` and answering `pm.pricing=internal` and
`pe.tenancy=shared`; the documents in this folder are from that sixth run.

Result: 39 decisions, 37 answered, 1 implied (`do.hosting=docker` from `pe.realtime=websocket`),
1 not applicable (`pm.trial`). 15 checks (17 before F5 and F6: `billing` and `tenancy` gone with
the internal and shared answers; 18 in the first run), 5 hooks, 8 denials, 77 files (83, 86).
Finding ids are defined in `../README.md`.

## 1. Answer fidelity

Pass. All 37 answers recorded as given. Hosting was left unanswered on purpose and came out as
`docker (implied by pe.realtime)`, as the WebSocket option promises. `pm.trial` correctly not
applicable. The audience answer implies `pm.pricing=internal`, `pm.signup=invite`,
`pe.tenancy=shared` and `pe.rendering=spa`; the file answers all four explicitly with the same
values, so they are recorded as answered with no conflict.

## 2. Enforcement fidelity

Pass both ways: 45 rules, 9 decision checks, 5 hooks, 8 denials, 61 decision files, and the 6
actions `do.testing=unit` suppresses are absent: the `auth` check (wanted by both `pm.signup=invite`
and `pe.auth=email-password`), the `admin` check, and the three specs, each with a note in
`DECISIONS.md`. Hooks: the three always-on, no-edit-migrations (`on-deploy`), the warning Stop
hook. `check:image` arrives with the implied Docker hosting.

## 3. Build prompt

First run: the template (F1). Second run: the model's, 10,971 bytes. The first probe is handled
correctly again ("no email is sent, so an admin issues an invite and copies the link by hand",
with a seed script for the first invite if the scaffold has no path to it). On tenancy it is less
alarmed than the 2026-11-16 comparison prompt, which made the mismatch a step: this one accepts
"a dispatcher's board shows the jobs and drivers that account owns", reads "changes from others" as
changes arriving through the API, and keeps the veto in "Do not": "do not add teams, organisations
or a cross-account shared board, and do not bypass `withOwner()` to fake one. Revisit `pe.tenancy`
instead." Both readings are faithful to the decision; F5 is the decision's problem. It puts
permissions and limits before any UI, gates the live feed so the board works with a refresh, and
forbids browser tests, matching the fixed testing answer.

## 4. Technical judgment

- **Single tenancy means per-user ownership, which is wrong for a shared internal tool (F5,
  fixed).** `pe.tenancy=single` writes `withOwner()` and a rule that every domain table has
  `user_id` and every query is scoped to one user. Dispatch jobs belong to the company. `teams`
  would be wrong too (one company is not many tenants). Sixth run: `pe.tenancy=shared` writes a
  `lib/tenant.ts` that only resolves the signed-in user, the rule says access is by role through
  `lib/authz.ts` and no query is scoped by who created a row, `check:tenancy` is gone, and
  `lib/export.ts` reads `scope` from the module instead of refusing every export query. The
  model's prompt now builds on it: "one shared board", "do not add a `user_id` or
  `organisation_id` boundary to domain tables ... access is by role only".
- **Invite without email is coherent (probe passed).** `lib/invites.ts` depends on nothing in
  `lib/email`; the schema comment says the token is "handed once to the inviter (or emailed)".
- **The npm audit gate was gone (F2, fixed).** `check:audit` is `npm audit` again;
  `check:audit-log` is the audit-log test.
- **Unit-only testing shipped Playwright checks (F3, fixed).** `check:auth` and `check:admin` and
  their specs are no longer generated; `DECISIONS.md` notes each under the decision that wanted it.
- **Billing on an internal tool (F6, fixed).** `pm.pricing=free` wrote a plans file, entitlements
  and `check:billing` for a product nobody is charged for. Sixth run: `pm.audience=team` implies
  `pm.pricing=internal`, which adds one rule and no billing module; the prompt's "Do not" list
  starts with billing and plans.
- **Best-effort accessibility was my wrong call.** A tool used eight hours a day by a team is
  exactly where keyboard access matters. The bank recommended AA; it was right, and advisory means
  it could only say so.
- The rest fits: hard deletes with audited confirmation, a fixed brand scheme still fed by tokens,
  desktop only with a recorded minimum width, WebSockets on a container with migrations on deploy,
  a versioned API for the telematics and warehouse systems.

## 5. Bank gaps

- SSO or OIDC sign-in. A company with Google Workspace or Entra will not want email and password;
  `pe.auth` offers only "social sign-in later".
- Background jobs and queues for ingesting telematics events.
- Maps and other third-party scripts as a product question, not only a security rule.
- Retention of location data.

## 6. Full offline scaffold

Run after the first replay (2026-11-16) and again after F14 to F17 were fixed (2026-11-17), with
the same answers and `--offline`, with create-next-app and `npm install`, then every `check:*`
script by hand; `check:image` (`docker build`) was not run either time.

Third run (2026-11-28, with `team`, `internal` and `shared`): 13 of 14 pass, `check:audit` the
exception (F13); `check:export` passes with `assertScoped()` reading the shared scope, and
`check:authz` and `check:audit-log` pass with no tenancy module to scope by. Second run: 15 of 16
pass, `check:audit` the exception (F13). `check:lint` passes with the
WebSocket server writing to stdout and the idea's apostrophe escaped in the starter page (F14,
F17); `check:openapi` passes with the API key scheme applied at document level (F14); the authz
and tenancy suites pass with the schema files importing `db/dialect.ts` (F15). The third tree
upgraded in place to Vitest 5 on 2026-11-29 passes `check:audit` and `check:fast` (F13 fixed, D20).

First run: 15 of 18 passed. The failures, since fixed:

- `check:lint`: `no-console` errors in `app/api/v1/openapi.ts` and `server/ws.ts`. Both templates
  come from options the recommended path never takes (`pe.api=rest-openapi`,
  `pe.realtime=websocket`), and both break the `console.* is a lint error` rule that
  `do.observability` adds (F14). A third error is create-next-app's own starter `app/page.tsx`
  (`react/no-unescaped-entities`), which the agent rewrites first anyway.
- `check:openapi`: Redocly fails the empty document because the `apiKey` security scheme is
  declared and never used. The template should apply it at the document level so a scaffold with
  no endpoints yet passes its own gate (F14).

## Verdict

Both probes resolved correctly in every run. The tenancy mismatch (F5) was the most important bank
finding in the set; the first two model-written prompts saw it, one as a step and one as a
prohibition, and the third builds on the shared workspace the bank now offers. The two template bugs on the non-recommended path (F14) and the apostrophe in the idea (F17) are
fixed; the second full scaffold passes everything but `npm audit`, and that too since F13.
