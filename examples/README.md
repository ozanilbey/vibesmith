# Examples: five use cases, replayed and reviewed

Five products with different shapes, each run through the CLI with a complete set of answers,
then checked three ways: the answers against `DECISIONS.md`, the rules, checks, hooks and
denials against the answers, and the bank's defaults and implications against what the idea
actually needs. Written 2026-11-16 against commit `4d859f4` plus these files. Nothing in `src/`,
`questions/` or `templates/` was changed for this; the examples record what the tool did.

| Folder | Idea | Stresses | Answered / implied / n.a. | Checks / hooks |
| --- | --- | --- | --- | --- |
| `todo-app` | a personal todo app I run on my laptop | no accounts, SQLite, no hosting | 24 / 1 / 13 | 10 / 4 |
| `invoice-saas` | invoicing and expense tracking for small accounting firms and their clients | the heavy path: seat pricing, teams, admin, API, i18n, every devops option | 38 / 0 / 0 | 26 / 6 |
| `recipe-community` | a community site where home cooks publish recipes and others save and rate them | public SEO pages, magic links, moderation, uploads, GDPR, free | 37 / 0 / 1 | 21 / 5 |
| `clinic-booking` | appointment booking for a physiotherapy clinic with three therapists and a receptionist | flat pricing with trial, invite-only, fine-grained permissions, Docker, SSE; two probes | 38 / 0 / 0 | 23 / 6 |
| `ops-dashboard` | an internal live dispatch dashboard for a logistics company's operations team | invite without email, WebSockets implying Docker, desktop, hard deletes; two probes | 36 / 1 / 1 | 18 / 5 |

## What is in each folder

| File | What |
| --- | --- |
| `answers.json` | the input: idea, persona, and every answer with a one-line reason where it is not the recommended one; the CLI reads `decisions[]` and ignores the rest |
| `DECISIONS.md`, `decisions.json` | generated decision log |
| `CLAUDE.md`, `.claude/settings.json` | generated rules, hooks and denials |
| `BUILD_PROMPT.md` | what the CLI wrote: the offline template in all five runs, see F1 |
| `BUILD_PROMPT.model.md` | what Claude wrote when the same prompt was sent over stdin, for comparison |
| `files.txt` | every path the run generated |
| `REVIEW.md` | the review: fidelity, enforcement, build prompt, technical judgment, bank gaps |

## How a run was made

```bash
examples/run.sh todo-app /tmp/examples    # regenerate one; copies the documents back here
node examples/check.mjs todo-app          # answers.json against decisions.json
node examples/expect.mjs todo-app /tmp/examples/todo-app   # YAML-derived rules, checks, hooks, denials, files against the tree
```

`run.sh` passes `--answers --depth thorough --no-scaffold --no-install`, so create-next-app and
`npm install` are skipped and only the documents, config fragments, checks, hooks and skill are
written. Claude was attached (not `--offline`), so the model's select step ran and the build
prompt was requested from it. `expect.mjs` derives its expectations from `questions/*.yaml`
directly, not from `src/apply.ts`, so it is an independent check of the engine.

`todo-app` and `ops-dashboard` were afterwards also run in full (`--offline`, with create-next-app
and `npm install`) and every `check:*` script was run by hand; the results are in their reviews.

## Results in one line each

- Answer fidelity: 5 of 5 pass. Every answer recorded as given; every implied, defaulted and
  not-applicable status correct; the one deliberate conflict recorded in a Conflicts section.
- Enforcement fidelity: 5 of 5 pass both ways. 220 rules, 76 decision checks, 26 hooks, 40 denials
  and 358 decision files expected from the YAML were all present; nothing present that no decision
  produced.
- Build prompt: 0 of 5 reached the model (F1). The five model-written prompts generated for
  comparison contradict no decision and found three real problems the templates could not.
- Technical fit: good for the SaaS the bank was designed around (`invoice-saas`), with sharp
  edges for a local tool, a public-content site and a shared internal tool (F4, F5, F6).
- Full scaffold: `todo-app` 8 of 10 checks pass, `ops-dashboard` 15 of 18 (F4, F13, F14).

## Findings

Engine and CLI bugs first, then bank design, then observations. None is fixed here.

**F1. The build prompt never reaches the model.** `src/model/claude-code.ts` passes
`--tools ""` immediately before the prompt. `--tools` takes a list, so it swallows the prompt and
`claude -p` exits with "Input must be provided either through stdin or as a prompt argument".
Select and phrase work only because `--json-schema` sits between the two. Verified with four
argument orders on Claude Code 2.1.322: `--tools "" PROMPT` fails; `--tools="" PROMPT`,
`PROMPT --tools ""` and `--tools "" --json-schema ... PROMPT` work. The adapter returns null, the
CLI falls back to the template, and the spinner still says "BUILD_PROMPT.md written" without the
"(templated; no model)" suffix because that text keys off the adapter's name, not the result.
`docs/claude-code.md` lists select and phrase as verified and never claimed the build prompt was;
it was not. Fix: `--tools=""` or the prompt on stdin, and report the fallback honestly.

**F2. Two checks are both named `audit`, and the second silently replaces the first.** Security's
always-on `check:audit` is `npm audit --audit-level=high`; `ad.audit=log` adds `check:audit` as
`vitest run tests/audit`. `plan.checks` is a map keyed by name (`src/apply.ts`), so the
vulnerability gate disappears from every project that wants an audit log: `invoice-saas`,
`clinic-booking` and `ops-dashboard` here. `DECISIONS.md` records no conflict and the validator
has no rule against duplicate check names across the bank. Fix: rename the audit-log check, make
`scripts/validate.mjs` reject duplicate check names, and have `apply.ts` record a check-name
conflict the way it records file conflicts.

**F3. "Unit tests only" is promised, not built.** `do.testing=unit` says "answers that would add
browser tests record them as advisory instead" and adds the rule "browser tests are out of scope
by decision". No code does the demotion. `recipe-community` (unit) has four Playwright checks
(`admin`, `a11y`, `responsive`, `auth`), `ops-dashboard` two. The base scaffold also installs
`@playwright/test` and writes `playwright.config.ts` unconditionally; `todo-app` has both with
no check that uses them. Fix: either implement the demotion in `apply.ts` or change the option's
consequence and rule to say what actually happens, and make Playwright a dependency of the options
that use it.

**F4. The soft-delete templates are Postgres-only.** `lib/soft-delete.ts` and
`app/api/cron/purge/route.ts` call `db.execute` and use `now() - make_interval(...)`. With
`pe.database=sqlite` the full scaffold fails `check:types` ("Property 'execute' does not exist on
type 'BetterSQLite3Database'"). `soft` is the default, so every SQLite project that does not say
`hard` fails typecheck out of the box. The purge route also expects a scheduler with `CRON_SECRET`;
with `do.hosting=none` or `docker` nothing calls it. Fix: dialect-aware template (`run` on SQLite,
date arithmetic per dialect) and a note or script when there is no platform cron.

**F5. `pe.tenancy=single` means per-user ownership, which two of five products cannot use.**
It writes `withOwner()` and the rule "every domain table has user_id and every query goes through
withOwner()". For `ops-dashboard` the data belongs to the company, not a user; the model-written
prompt noticed and told the agent to report it rather than widen the scope. For
`recipe-community` the public pages read across owners by definition; the model-written prompt
told the agent to stop and revisit if `lib/tenant.ts` had no sanctioned cross-owner read. The bank
needs a third answer, "one shared workspace", and the `single` option needs a sanctioned public
read for content sites. This is the finding most likely to stop a real build on day one.

**F6. The bank's vocabulary assumes a SaaS.** `pe.auth=none` is labelled "No accounts, it is a
public tool"; `pe.rendering=spa` is "No, it is an app behind a login"; both are false for a
private local tool and land in `DECISIONS.md` and the build prompt. `pm.pricing` has no "internal,
not a product" answer, and `free` still writes a plans file, entitlements and `check:billing`.
The topic shown for `pe.rendering` is "search", which reads as site search and means Google
indexing. A "who is this for" question (just me, my team, the public) would fix the labels and let
security skip its auth-only rules.

**F7. Implications are exact-value, so a stronger answer registers as a conflict.**
`pe.tenancy=teams` implies `ad.roles=roles`; answering `permissions` first is kept and recorded as
a conflict in `clinic-booking`. Correct behaviour, wrong alarm: fine-grained permissions satisfy
what teams need. `implies` could accept a set of values.

**F8. The blocking Stop hook runs everything, every turn.** `invoice-saas`: 26 checks including
five Playwright suites, a Storybook build and an OpenAPI regenerate-and-lint. `clinic-booking`:
23 including `docker build`. `todo-app`: `npm audit`, so the network, on every turn end. This is
`docs/decisions.md` D10's open question with numbers. The `check:image` run for `ops-dashboard`
did not finish inside the ten minutes given to the whole check pass.

**F9. Replay is not a faithful replay (read from code, not triggered here).** With `--answers`
the CLI sets `acceptAllRun`, so any selected question missing from the file gets the recommended
answer and is recorded as `answered`; and `answer()` does not check `requires`, so an answer to a
question its gate rules out is recorded as answered rather than not applicable. These five files
answer every applicable question, so neither path fired, but the `revisit-decision` skill relies
on replay and the first one would misreport what a person decided.

**F10. Every headless call carries the user's MCP servers.** A trivial `claude -p` call from this
machine reads 62,789 cached tokens of context; with `--strict-mcp-config --mcp-config=<empty>` it
reads 649. The adapter does not pass those flags. Note that `--mcp-config` is a list flag like
`--tools`, so it needs the `=` form or it swallows the prompt too.

**F11. The model-written prompts are the strongest artefact in the set.** Between 7,000 and
12,000 characters against the template's 3,000, concrete about the domain, ordered so permissions
precede UI, and honest about what a person still has to do (retention period, branch protection,
Renovate app, secrets). They found F5 twice and the scheduler problem in F4 without being asked.
Once F1 is fixed this is what every project will get.

**F12. The resolver is right where it was tested.** Not-applicable cascades through
`pe.auth=none` to 13 questions; `do.hosting` is implied from SQLite and from WebSockets; an
explicit answer beats a later implication and the conflict is written down; an invite flow without
an email provider is coherent (`lib/invites.ts` hands the token to the inviter).

**F13. The always-on `npm audit` gate fails on a fresh scaffold today.** Seventeen advisories,
two critical in `tinypool` through Vitest; the fix is a Vitest major. Environmental, and it argues
for pinning Vitest in `PINNED` or auditing production dependencies only.

**F14. Two templates on the non-recommended path fail their own gates.** `app/api/v1/openapi.ts`
and `server/ws.ts` use `console.*`, which `do.observability` makes a lint error; and the empty
OpenAPI document declares an `apiKey` security scheme that Redocly rejects as unused. Neither
`pe.api=rest-openapi` nor `pe.realtime=websocket` is on the recommended or all-defaults path, so
the two verified runs never exercised them. This is the option-combination matrix the decision
log asked for, found by hand.

## Bank gaps, across the five

Questions the ideas needed and the bank does not ask: who the users are (staff, customers, both,
just me); data sensitivity (health, finance) driving read auditing, encryption and retention; site
search; scheduling and reminders; payments the product collects for its customers as opposed to
charging them; generated documents; image processing for uploads; caching for public pages; SSO
or OIDC sign-in; background jobs and queues; backups. Each review lists the ones its idea hit.

## What to do with this

The order that pays: fix F1 (one token) and re-run `run.sh` for all five so the committed
`BUILD_PROMPT.md` files become the model's; fix F2 and F3 (both make a true sentence in the bank
false in the project); fix F4 and F14 (fresh scaffolds that fail their own checks); then decide
F5 and F6 as bank design. F9 and F10 are small adapter and CLI changes. F8 stays an open question.
