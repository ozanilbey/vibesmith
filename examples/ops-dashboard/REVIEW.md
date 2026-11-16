# Review: ops-dashboard

Idea: *an internal live dispatch dashboard for a logistics company's operations team*. Persona:
an in-house team replacing a spreadsheet: internal, free, desktop, live. Two deliberate probes.
Run on 2026-11-16 with Claude attached, `--answers answers.json --depth thorough --no-scaffold --no-install`.

Result: 38 decisions, 36 answered, 1 implied (`do.hosting=docker` from `pe.realtime=websocket`),
1 not applicable (`pm.trial`). 18 checks, 5 hooks, 8 denials, 86 files. Finding ids are defined
in `../README.md`.

## 1. Answer fidelity

Pass. All 36 answers recorded as given. Hosting was left unanswered on purpose and came out as
`docker (implied by pe.realtime)`, as the WebSocket option promises. `pm.trial` correctly not
applicable.

## 2. Enforcement fidelity

Pass both ways: 45 rules, 14 decision checks, 5 hooks, 8 denials, 68 decision files. Hooks: the
three always-on, no-edit-migrations (`on-deploy`), the warning Stop hook. `check:image` arrives
with the implied Docker hosting.

## 3. Build prompt

Template (F1). The model-written version (`BUILD_PROMPT.model.md`) found the biggest problem in
this example by itself and made it a step: "The single-user tenancy decision means each account
sees only its own jobs and drivers. An operations team may expect one board shared by every
dispatcher. Do not widen the scope yourself... say in your final summary that a shared board needs
the revisit-decision skill run on `pe.tenancy`." It also handled the first probe correctly ("there
is no email provider, so an invite is a link the admin copies and passes on") and gated live
updates behind a feature flag so the board still works with a refresh.

## 4. Technical judgment

- **Single tenancy means per-user ownership, which is wrong for a shared internal tool (F5).**
  `pe.tenancy=single` writes `withOwner()` and a rule that every domain table has `user_id` and
  every query is scoped to one user. Dispatch jobs belong to the company. `teams` would be wrong
  too (one company is not many tenants). The bank has no "one shared workspace" answer, and this
  is the first thing the build agent would hit.
- **Invite without email is coherent (probe passed).** `lib/invites.ts` depends on nothing in
  `lib/email`; the schema comment says the token is "handed once to the inviter (or emailed)".
- **The npm audit gate is gone (F2)**, `ad.audit=log` again.
- **Unit-only testing still ships Playwright checks (F3).** `check:auth` and `check:admin` run
  Playwright while `CLAUDE.md` says browser tests are out of scope.
- **Billing on an internal tool (F6).** `pm.pricing=free` writes a plans file, entitlements and
  `check:billing` for a product nobody is charged for. `pm.pricing` has no "not a product" answer.
- **Best-effort accessibility was my wrong call.** A tool used eight hours a day by a team is
  exactly where keyboard access matters. The bank recommended AA; it was right, and advisory means
  it could only say so.
- The rest fits: hard deletes with audited confirmation, a fixed brand scheme still fed by tokens,
  desktop only with a recorded minimum width, WebSockets on a container with migrations on deploy,
  a versioned API for the telematics and warehouse systems.

## 5. Bank gaps

- A shared-workspace tenancy option (one organisation, everyone sees everything).
- SSO or OIDC sign-in. A company with Google Workspace or Entra will not want email and password;
  `pe.auth` offers only "social sign-in later".
- Background jobs and queues for ingesting telematics events.
- Maps and other third-party scripts as a product question, not only a security rule.
- Retention of location data.

## 6. Full offline scaffold

Run afterwards with the same answers and `--offline`, with create-next-app and `npm install`,
then every `check:*` script by hand. 15 of 18 pass; `check:image` is recorded separately below.
The failures:

- `check:lint`: `no-console` errors in `app/api/v1/openapi.ts` and `server/ws.ts`. Both templates
  come from options the recommended path never takes (`pe.api=rest-openapi`,
  `pe.realtime=websocket`), and both break the `console.* is a lint error` rule that
  `do.observability` adds (F14). A third error is create-next-app's own starter `app/page.tsx`
  (`react/no-unescaped-entities`), which the agent rewrites first anyway.
- `check:openapi`: Redocly fails the empty document because the `apiKey` security scheme is
  declared and never used. The template should apply it at the document level so a scaffold with
  no endpoints yet passes its own gate (F14).

## Verdict

Both probes resolved correctly. The tenancy mismatch is the most important bank finding in the
set, and the model-written prompt caught it unprompted. The full scaffold adds two template bugs on
the non-recommended path.
