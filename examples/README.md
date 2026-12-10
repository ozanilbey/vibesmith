# Examples: five use cases, replayed and reviewed

Five products with different shapes, each run through the CLI with a complete set of answers,
then checked three ways: the answers against `DECISIONS.md`, the rules, checks, hooks and
denials against the answers, and the bank's defaults and implications against what the idea
actually needs. Written 2026-11-16 against commit `4d859f4`, when nothing in `src/`, `questions/`
or `templates/` was changed for it. On 2026-11-17 findings F1 to F4 were fixed and all five were
regenerated with the same answer files. Five more regenerations followed the later fix passes; the
documents here are from the sixth run (2026-11-28), after the `pm.audience` question was added
and every answer file gained an audience line, and the reviews say what changed in each.

| Folder | Idea | Stresses | Answered / implied / n.a. | Checks / hooks |
| --- | --- | --- | --- | --- |
| `todo-app` | a personal todo app I run on my laptop | just me, no accounts, SQLite, no hosting | 25 / 1 / 13 | 10 / 4 |
| `invoice-saas` | invoicing and expense tracking for small accounting firms and their clients | the heavy path: seat pricing, teams, admin, API, i18n, every devops option | 39 / 0 / 0 | 27 / 6 |
| `recipe-community` | a community site where home cooks publish recipes and others save and rate them | public SEO pages with single-user ownership, magic links, moderation, uploads, GDPR, free, unit tests only | 38 / 0 / 1 | 17 / 5 |
| `clinic-booking` | appointment booking for a physiotherapy clinic with three therapists and a receptionist | flat pricing with trial, invite-only, fine-grained permissions, Docker, SSE; two probes | 39 / 0 / 0 | 24 / 6 |
| `ops-dashboard` | an internal live dispatch dashboard for a logistics company's operations team | my team: internal pricing and one shared workspace, invite without email, WebSockets implying Docker, desktop, hard deletes, unit tests only; two probes | 37 / 1 / 1 | 15 / 5 |

Check counts moved between runs: `invoice-saas` and `clinic-booking` got `check:audit` back
(F2), `recipe-community` lost four Playwright checks and `ops-dashboard` two while gaining
`check:audit` (F3, F2); on 2026-11-28 `ops-dashboard` lost `check:billing` and `check:tenancy` with
its new `internal` and `shared` answers (F5, F6).

## What is in each folder

| File | What |
| --- | --- |
| `answers.json` | the input: idea, persona, and every answer with a one-line reason where it is not the recommended one; the CLI reads `decisions[]` and ignores the rest |
| `DECISIONS.md`, `decisions.json` | generated decision log |
| `CLAUDE.md`, `.claude/settings.json` | generated rules, hooks and denials |
| `BUILD_PROMPT.md` | what Claude wrote from the decisions and rules (the first run had the offline template in all five, see F1) |
| `files.txt` | every path the run generated |
| `REVIEW.md` | the review: fidelity, enforcement, build prompt, technical judgment, bank gaps |

## How a run was made

```bash
examples/run.sh todo-app /tmp/examples    # regenerate one; copies the documents back here
node examples/check.mjs todo-app          # answers.json against decisions.json
node examples/expect.mjs todo-app /tmp/examples/todo-app   # YAML-derived rules, checks, hooks, denials, files against the tree
npm run matrix -- --out /tmp/matrix            # every option against both bases, offline (section below)
npm run matrix -- --check --out /tmp/matrix    # the same, composed on one scaffold, every fast check run
```

`run.sh` passes `--answers --depth thorough --no-scaffold --no-install`, so create-next-app and
`npm install` are skipped and only the documents, config fragments, checks, hooks and skill are
written. Claude was attached (not `--offline`), so the model's select step ran and the build
prompt came from it. `expect.mjs` derives its expectations from `questions/*.yaml` directly, not
from `src/apply.ts`, including which actions a chosen option's `suppress` vetoes, so it is an
independent check of the engine.

`todo-app` and `ops-dashboard` were also run in full on 2026-11-16 (`--offline`, with
create-next-app and `npm install`) and every `check:*` script run by hand; `todo-app` and
`recipe-community` again on 2026-11-17 after the fixes. The results are in their reviews.

## The option matrix

The five examples follow five hand-chosen answer sets, and the full scaffolds eight. Findings F14
to F17 were template bugs on paths none of them took, found by hand. `examples/matrix.mjs` makes
that search systematic: one generated tree per option that differs from a base, against two bases
(every question at its default, as `--answers` alone leaves it; every question at its recommended
answer, as `--yes` does), plus seven named combinations the one-at-a-time matrix cannot reach
(SQLite with seat pricing, the tokens file with headless primitives and a brand scheme, Docker
with WebSockets and Sentry, i18n with admin pages and GDPR, OpenAPI with magic links and a
waitlist, a team tool with exports and impersonation, and a SQLite project answering every
schema-writing option). The idea text carries an apostrophe on purpose (F17). Every tree is
verified offline: the answer given is the decision recorded, or the base gated it out and the
report says so; the enforcement matches the decisions both ways (`expect.mjs`); and four
invariants hold: no `Not yet generated` section, every `check:*` reachable from `npm run check`,
no unfilled `{{placeholder}}`, every hook script present and executable. With `--check`, each
tree is laid over one cached create-next-app scaffold, shares one `node_modules` holding the
union of every tree's dependencies, and runs each of its fast checks for real. The report lands in
`report.md` and `report.json` under `--out`.

First run (2026-11-29, offline): 115 trees (54 per base, 7 named), 115 pass in 13 seconds, after
one engine fix the run itself forced (F19). Under the defaults base five answers are gated out and
reported as such: a trial without paid pricing, impersonation and moderation without admin pages,
previews without hosting.

With `--check` (the same day): the first run failed every tree on a composition mistake of the
runner itself (the scaffold's `.next/types`, where Next 16 declares `LayoutProps`, was left out),
then 107 of 115 trees passed 1950 of 1958 fast checks, and the eight failures were four template
bugs on paths no example took: F20 to F23 below. After the fixes, the eight trees and the seven
named combinations pass 21 of 21, and a last full run passes 115 of 115. One scaffold and one
union install of 52 packages serve all 115 trees; the run takes about ten minutes.

## Results in one line each

- Answer fidelity: 5 of 5 pass, every run. Every answer recorded as given; every implied,
  defaulted and not-applicable status correct; the one deliberate conflict recorded while it was
  one (F7). Sixth run: 195 answers across the five files, no conflicts, the `me` and `team`
  audience answers agreeing with what the files answer explicitly.
- Enforcement fidelity: 5 of 5 pass both ways, both runs. Second run: 220 rules, 69 decision
  checks, 26 hooks, 40 denials and 352 decision files expected from the YAML were all present,
  16 actions correctly suppressed and absent, nothing present that no decision produced.
- Build prompt: first run 0 of 5 reached the model (F1); second run 5 of 5 did, 7,355 to 10,971
  bytes each, contradicting no decision.
- Technical fit: good for the SaaS the bank was designed around (`invoice-saas`); the sharp
  edges for a local tool, a public-content site and a shared internal tool (F5, F6, F15) are
  fixed, and the sixth run's prompts for `ops-dashboard` and `recipe-community` build on the
  shared workspace and the public read instead of warning about them.
- Full scaffold, first run: `todo-app` 8 of 10 checks pass, `ops-dashboard` 15 of 18 (F4, F13,
  F14). After F1 to F4: `todo-app` 9 of 10 (only `npm audit` fails, F13), `recipe-community` 15 of
  17 (`npm audit`, and 27 i18n lint errors, F16). After F14 to F17: `invoice-saas` 26 of 27,
  `ops-dashboard` 15 of 16 (Docker build not run), and a SQLite project answering every
  schema-writing option (email-password auth, invites, permissions, audit log, admin pages,
  impersonation, exports, moderation, soft delete, database flags, GDPR, SSE, OpenAPI, structured
  logs) 19 of 20, where `drizzle-kit generate` produced thirteen SQLite tables. After F18 (and F7,
  F9, F10) on 2026-11-26: the same SQLite project 19 of 20 again with `ban()` through `runAll()`,
  `recipe-community` 16 of 17 (Postgres, moderation queue). In every case the one failure is
  `npm audit` (F13). After F5 and F6 (2026-11-28): `ops-dashboard` with the shared
  workspace 13 of 14 run (`check:image` not run; `npm audit` the failure), `recipe-community` with
  the public read 16 of 17, `todo-app` 9 of 10, and a SQLite project with single-user tenancy and
  CSV exports passes its tenancy and export checks, so the public read and the `scope` guard work
  on both dialects. The one failure everywhere is `npm audit` (F13). After F13 (2026-11-29):
  `todo-app` installed fresh with Vitest 5 passes 10 of 10, and the `ops-dashboard` and
  `recipe-community` trees upgraded in place pass `check:audit` and `check:fast`.

## Findings

Engine and CLI bugs first, then bank design, then observations. F1 to F4 were fixed on 2026-11-17
and the five examples regenerated (see "Fixed" under each); the rest stand.

**F1. The build prompt never reaches the model.** `src/model/claude-code.ts` (now `src/adapters/claude-code/model.ts`) passes
`--tools ""` immediately before the prompt. `--tools` takes a list, so it swallows the prompt and
`claude -p` exits with "Input must be provided either through stdin or as a prompt argument".
Select and phrase work only because `--json-schema` sits between the two. Verified with four
argument orders on Claude Code 2.1.322: `--tools "" PROMPT` fails; `--tools="" PROMPT`,
`PROMPT --tools ""` and `--tools "" --json-schema ... PROMPT` work. The adapter returns null, the
CLI falls back to the template, and the spinner still says "BUILD_PROMPT.md written" without the
"(templated; no model)" suffix because that text keys off the adapter's name, not the result.
`docs/claude-code.md` lists select and phrase as verified and never claimed the build prompt was;
it was not. **Fixed:** every call now sends the prompt on stdin (`runWithStdin`), which no list
flag can swallow; the CLI says "(templated; the model call failed)" when the model returns
nothing, judged by the result and not by whether a model was attached; the fake-binary test
asserts the prompt is on stdin and not in the arguments, and a CLI test runs a `claude` that fails
and checks the message. The five `BUILD_PROMPT.md` files here are now the model's.

**F2. Two checks are both named `audit`, and the second silently replaces the first.** Security's
always-on `check:audit` is `npm audit --audit-level=high`; `ad.audit=log` adds `check:audit` as
`vitest run tests/audit`. `plan.checks` is a map keyed by name (`src/apply.ts`), so the
vulnerability gate disappears from every project that wants an audit log: `invoice-saas`,
`clinic-booking` and `ops-dashboard` here. `DECISIONS.md` records no conflict and the validator
has no rule against duplicate check names across the bank. **Fixed:** the audit-log check is
`check:audit-log`; the validator's duplicate-name rule now includes always-on domain checks (it
rejected the old bank, then passed the rename); `buildPlan` keeps the first command and records a
check conflict, rendered in `DECISIONS.md` under "File, script and check conflicts", with a test
that forks the bank to recreate the collision.

**F3. "Unit tests only" is promised, not built.** `do.testing=unit` says "answers that would add
browser tests record them as advisory instead" and adds the rule "browser tests are out of scope
by decision". No code does the demotion. `recipe-community` (unit) has four Playwright checks
(`admin`, `a11y`, `responsive`, `auth`), `ops-dashboard` two. The base scaffold also installs
`@playwright/test` and writes `playwright.config.ts` unconditionally; `todo-app` has both with
no check that uses them. **Fixed:** options may carry `suppress` (regular expressions over other
options' check commands, file paths and package names, plus `why`; `docs/schema.md`, D15).
`do.testing=unit` suppresses `playwright test` checks, `*.spec.ts` files and Playwright packages,
and each dropped action is a note on the decision that wanted it. `@playwright/test` and
`playwright.config.ts` moved from the base to `do.testing=unit-e2e`. `expect.mjs` honours the
suppression and checks that suppressed checks and files are absent.

**F4. The soft-delete templates are Postgres-only.** `lib/soft-delete.ts` and
`app/api/cron/purge/route.ts` call `db.execute` and use `now() - make_interval(...)`. With
`pe.database=sqlite` the full scaffold fails `check:types` ("Property 'execute' does not exist on
type 'BetterSQLite3Database'"). `soft` is the default, so every SQLite project that does not say
`hard` fails typecheck out of the box. The purge route also expects a scheduler with `CRON_SECRET`;
with `do.hosting=none` or `docker` nothing calls it. **Fixed:** each `pe.database` option writes
`db/dialect.ts` with the same exports (`timestampColumn`, `now`, `daysAgo`, `run`,
`tableFunction`; D16), and the three soft-delete templates import from it instead of `pg-core`.
Verified by dropping the rendered files into the earlier full scaffolds: typecheck, lint and the
schema test pass on `todo-app` (SQLite) and the files compile on `ops-dashboard` (Postgres). The
purge route's header and the option's consequence now say that without a scheduler rows are kept.
Fixing this exposed F15.

**F5. `pe.tenancy=single` means per-user ownership, which two of five products cannot use.**
It writes `withOwner()` and the rule "every domain table has user_id and every query goes through
withOwner()". For `ops-dashboard` the data belongs to the company, not a user; the model-written
prompt noticed and told the agent to report it rather than widen the scope. For
`recipe-community` the public pages read across owners by definition; the model-written prompt
told the agent to stop and revisit if `lib/tenant.ts` had no sanctioned cross-owner read. The bank
needs a third answer, "one shared workspace", and the `single` option needs a sanctioned public
read for content sites. This is the finding most likely to stop a real build on day one.
**Fixed (2026-11-28):** `pe.tenancy=shared` writes a `lib/tenant.ts` with `requireUser()` and no
per-row scope, and the CSV export guard reads the module's `scope` instead of refusing every
query; `pe.tenancy=single` gains `withPublic()` and `publicWhere()`, the one sanctioned read
across owners, on tables with an `is_public` column, with two isolation test cases and a reworded
rule. `ops-dashboard` now answers `shared`; `recipe-community` keeps `single` and has a sanctioned
path for its browse page (`docs/decisions.md` D18).

**F6. The bank's vocabulary assumes a SaaS.** `pe.auth=none` is labelled "No accounts, it is a
public tool"; `pe.rendering=spa` is "No, it is an app behind a login"; both are false for a
private local tool and land in `DECISIONS.md` and the build prompt. `pm.pricing` has no "internal,
not a product" answer, and `free` still writes a plans file, entitlements and `check:billing`.
The topic shown for `pe.rendering` is "search", which reads as site search and means Google
indexing. A "who is this for" question (just me, my team, the public) would fix the labels and let
security skip its auth-only rules. **Fixed (2026-11-28):** `pm.audience` opens product management
with exactly those three answers; "my team" implies `pm.pricing=internal` (a rule, no billing
module), `pm.signup=invite`, `pe.tenancy=shared` and `pe.rendering=spa`, and "just me" implies
`pe.auth=none` and `pe.rendering=spa`. The two labels are reworded, the topic is `SEO`, and the
rate-limit rule moved from always-on security to the two sign-in options. The resolver skips an
implication whose gate is already unmet and retires an implied decision whose gate a later answer
rules out, so the new cross-domain implications cannot leave a stale record (D18).

**F7. Implications are exact-value, so a stronger answer registers as a conflict.**
`pe.tenancy=teams` implies `ad.roles=roles`; answering `permissions` first is kept and recorded as
a conflict in `clinic-booking`. Correct behaviour, wrong alarm: fine-grained permissions satisfy
what teams need. `implies` could accept a set of values. **Fixed (2026-11-26):** an implication
may list `accepts`, other values of the target that satisfy it; `pe.tenancy=teams` accepts
`permissions`, and `clinic-booking` regenerates without a conflict. The validator checks the
values exist and `docs/bank.md` shows them.

**F8. The blocking Stop hook runs everything, every turn.** `invoice-saas`: 26 checks including
five Playwright suites, a Storybook build and an OpenAPI regenerate-and-lint. `clinic-booking`:
23 including `docker build`. `todo-app`: `npm audit`, so the network, on every turn end. This is
`docs/decisions.md` D10's open question with numbers. The `check:image` run for `ops-dashboard`
did not finish inside the ten minutes given to the whole check pass. **Fixed (2026-11-28):** a
check may be marked `slow` in the bank (the five Playwright suites, the Storybook build, the Docker
image and `npm audit` are); the engine writes `check:fast` without them and `check` as
`check:fast` plus the slow ones; both Stop hooks run `check:fast`. `CLAUDE.md` marks the slow
checks and says done still means all of them pass (D19). Seventh regeneration: `invoice-saas`
leaves 7 of its 27 checks to `npm run check` and CI, `clinic-booking` 7 of 24, `ops-dashboard`
2 of 15, `recipe-community` 1 of 17, `todo-app` 1 of 10.

**F9. Replay is not a faithful replay (read from code, not triggered here).** With `--answers`
the CLI sets `acceptAllRun`, so any selected question missing from the file gets the recommended
answer and is recorded as `answered`; and `answer()` does not check `requires`, so an answer to a
question its gate rules out is recorded as answered rather than not applicable. These five files
answer every applicable question, so neither path fired, but the `revisit-decision` skill relies
on replay and the first one would misreport what a person decided. **Fixed (2026-11-26):**
`replay()` in the resolver applies the file's answers in dependency order, and `answer()` records
an answer whose `requires` is unmet as not applicable; `--answers` alone no longer accepts the
recommended option for what the file lacks but leaves it to finalize as defaulted (`--yes` still
means recommended). Tests cover the file-order case and the CLI's defaulted status.

**F10. Every headless call carries the user's MCP servers.** A trivial `claude -p` call from this
machine reads 62,789 cached tokens of context; with `--strict-mcp-config --mcp-config=<empty>` it
reads 649. The adapter does not pass those flags. Note that `--mcp-config` is a list flag like
`--tools`, so it needs the `=` form or it swallows the prompt too. **Fixed (2026-11-26):** every
call passes `--strict-mcp-config --mcp-config={"mcpServers":{}}`. Measured again: a one-word
prompt reads 76,408 tokens of context without the flags and 6,573 with them, in half the time.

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
for pinning Vitest in `PINNED` or auditing production dependencies only. **Fixed (2026-11-29):**
`PINNED` moves `vitest` and `@vitest/coverage-v8` from `^3` to `^5` (the `^3` dated from the
first port and guarded a types conflict that was lifted separately). The three installed scaffolds
upgraded in place and `todo-app` installed fresh from a clean lockfile pass `check:audit`,
`check:fast` and `npm run check`; four moderate advisories in `drizzle-kit` stay below the gate.
No regeneration was needed: the examples carry no `package.json`. The tool's own tree had the same
two critical advisories and moved to Vitest 5 as well (`docs/decisions.md` D20).

**F14. Two templates on the non-recommended path fail their own gates.** `app/api/v1/openapi.ts`
and `server/ws.ts` use `console.*`, which `do.observability` makes a lint error; and the empty
OpenAPI document declares an `apiKey` security scheme that Redocly rejects as unused. Neither
`pe.api=rest-openapi` nor `pe.realtime=websocket` is on the recommended or all-defaults path, so
the two verified runs never exercised them. This is the option-combination matrix the decision
log asked for, found by hand. **Fixed (2026-11-17, second pass):** the registry no longer logs
(`scripts/generate-openapi.mjs` reports instead, where console is allowed), the document applies
the `apiKey` scheme at document level and the health endpoint opts out with `security: []`, and
the WebSocket server writes its listen line to stdout.

**F15. Every schema template but soft delete is Postgres-only.** Found while fixing F4:
twenty-six templates import `drizzle-orm/pg-core` or call `pgTable()` (auth, audit, roles,
billing, flags, invites, waitlist, organisations, moderation, api-keys, their tests, and the
security middleware's imports). They typecheck on SQLite because the imports exist, so the full
`todo-app` scaffold passed `check:types` on them, but `drizzle-kit` with `dialect: sqlite` sees
no tables and every query against them fails at the first use. `pe.database=sqlite` is therefore
only honest for a project that answers `pe.auth=none`, `ad.audit=none`, `ad.roles=admin-flag` and
`pm.flags=env` or less, which `todo-app` nearly does. **Fixed (2026-11-17, second pass):**
`db/dialect.ts` now exports the table and column builders, the `QueryBuilder`, Better Auth's
provider name and `rows()`; all thirteen schema templates, the moderation and account-export
modules, the Better Auth server and the two isolation tests import from it, and a test fails if
any template outside the dialect and client files names a Drizzle dialect again (D16).

**F16. Templates with English literals fail lint under `pe.i18n=multi`.** Found by the second
full scaffold of `recipe-community`: `i18next/no-literal-string` reports 27 errors in the admin
layout and pages (`ad.admin-ui=builtin`, `ad.moderation=queue`), the consent banner
(`pm.privacy=gdpr`) and create-next-app's starter page. The i18n option makes the rule an error
and the other options' templates never went through it. Same shape as F14: an option combination
the two verified paths never exercised. **Fixed (2026-11-17, second pass):** the i18n lint
fragment exempts the scaffolded English screens by path (starter page, admin pages, waitlist page,
consent and impersonation banners, ui primitives) with a comment per line, and the option's rule
and note say that deleting an exemption is how a translated file comes under the rule. The
templates themselves cannot use next-intl, since their owners do not know whether it is installed.

**F17. The idea text was pasted raw into JSX.** The starter page rendered `{{idea}}` as JSX text,
so an idea with an apostrophe ("a logistics company's operations team") failed
`react/no-unescaped-entities`; the 2026-11-16 ops-dashboard review misread that error as
create-next-app's own starter. **Fixed:** templates have a `{{idea_jsx}}` placeholder that escapes
quotes, braces and angle brackets, the starter page uses it, and a render test covers it. The
idea still lands raw in a TypeScript string (`openapi.ts`) and a JSON string (`messages/en.json`),
where only a double quote would break it.

**F18. Async transactions on better-sqlite3 (open, found while fixing F15).** Drizzle's
better-sqlite3 driver runs `db.transaction` synchronously; `lib/moderation.ts` `ban()` passes an
async callback, which typechecks on both dialects but on SQLite commits before the awaited
statements run. `runAll()` in `db/dialect.ts` is written synchronously for SQLite; `ban()` is not
ported. A dialect-level `transaction()` helper, or a rule that templates never pass async
callbacks to `db.transaction`, would close it. **Fixed (2026-11-26):** `ban()` builds its two
statements with the query builders and runs them through `runAll()`; a test fails if any template
passes an async callback to `db.transaction`; and `pe.database=sqlite` adds the rule to
`CLAUDE.md` so the build agent does not reintroduce it.

**F19. A replayed answer to a question whose gate was not in the file was recorded as answered
(found by the matrix).** `replay()` waited for a gate that was in the file, but a gate that was
absent counted as settled, so `ad.impersonation=audited` alone produced a project with
impersonation and no admin pages, and `do.previews=per-pr` alone one with preview deployments and
no hosting; `finalize` then defaulted the gate to the value that rules the answer out and nothing
noticed. Every answer file written by the CLI contains its gates, so the five examples never hit
it; the revisit skill's edited copies and hand-written files can. **Fixed (2026-11-29):** a
missing gate is settled before the answer that depends on it, the way the interactive run pulls a
gate forward: under `--answers` alone it takes its default, under `--yes` the recommended answer;
entries whose gate is already decided go first, so an entry that implies the missing gate is
applied before the one that needs it; and the resolver tests cover the four cases
(`docs/decisions.md` D21).

**F20. The a11y lint fragments switched on rules that jsx-a11y keeps off, and the waitlist form
had unlabelled controls (found by the matrix with `--check`).** `eslint-a11y.tpl` raised every
key of the recommended config to an error, including the three it ships as `off`: a deprecated
`label-has-for`, `control-has-associated-label` (which does not resolve a `<label htmlFor>`), and
`anchor-ambiguous-text`. Any JSX with a form then failed lint under `ds.accessibility=aa`, the
default; the waitlist page was the first form in the bank and lost four errors to it, two of them
real: its `<label>` had no `htmlFor` and its controls no `id`. The five examples never answered
`pm.signup=waitlist`. **Fixed (2026-11-29):** both fragments keep the recommended levels for the
rules that are off and raise the others with their options intact (a test renders each fragment
against a fake plugin); the waitlist controls carry ids and their labels `htmlFor`; and a template
test requires every `<label>` to have `htmlFor` and every control an `id` or `aria-label`.

**F21. Analytics events imported the plans file (found by the matrix with `--check`).**
`lib/analytics-events.ts` (`pm.analytics=posthog`, recommended) typed two event properties with
`PlanId` from `lib/billing/plans`, which exists only when pricing is a plan; with `pe.auth=none`,
`pm.audience=me` or `team`, or `pm.pricing=internal`, typecheck failed on the import. **Fixed
(2026-11-29):** the plan id is an opaque string in the events file; analytics does not depend on
billing.

**F22. Impersonation imported the audit module that an explicit `ad.audit=none` had removed
(found by the matrix with `--check`).** `ad.impersonation=audited` implies `ad.audit=log`, and an
explicit answer beats an implication with the conflict recorded (D17), so the resolver was right
and the project did not compile: `lib/impersonation.ts` imports `@/lib/audit`. **Fixed
(2026-11-29):** `ad.audit=none` writes `lib/audit.ts` from `audit-noop`, the same call shape and
no effect, with its header saying so and pointing at the conflict in `DECISIONS.md`. The features
that audit compile and run; the decision log says nothing is recorded.

**F23. The Storybook story imported the shadcn button (found by the matrix with `--check`).**
`ds.storybook=storybook` (recommended) writes `components/ui/button.stories.tsx`, which imports
`./button`; with `ds.components=headless` or `none` there is no button. **Fixed (2026-11-29):**
both answers `suppress` the story file (D15), with the reason recorded on the storybook decision.
The rule that every primitive has a story stands; there is no primitive yet to give one to.

**F24. `npm install` failed on every fresh scaffold with accessibility on (found by the first install of
the packed tarball, 2026-12-09).** create-next-app now ships ESLint 10, and `eslint-plugin-jsx-a11y`
6.10.2, the latest, declares a peer range that stops at 9. Both accessibility answers added the plugin as
a root devDependency at `latest`, so npm refused the tree with `ERESOLVE` and the project was written
without its node_modules. The matrix had not seen it: its `--check` runs lay trees over one cached
scaffold, and the cache dated from before Next moved to ESLint 10. **Fixed (2026-12-09):**
`eslint-config-next` already depends on the plugin and registers it in its core-web-vitals config,
where it runs on ESLint 10 without complaint; the two fragments now take the plugin object from that
config and the bank no longer adds the package. The fragments throw a plain error should Next stop
registering it. The lesson for the matrix is recorded with D21: delete the cached scaffold before a
`--check` run that is meant to catch drift.

**F25. `npm install` failed with analytics and email both on (same tarball run, after F24).**
`posthog-node` declares an optional peer on `@react-email/render` at `^2.1.0`, and
`@react-email/components`, which the email answer added, pins render to exactly 2.0.6 in every
release it has. Two `latest` packages from two unrelated options disagreed about a third, and npm
refused. **Fixed (2026-12-09):** the email answer depends on `@react-email/render` itself, which both
`resend` and `posthog-node` accept at any current version; `lib/email.ts` imports `render` from
there, and the welcome email is plain JSX with inline styles (no head element either: Next's lint
runs on `emails/` and warns on one, and the lint gate allows no warnings). The components
package's layout primitives were not earning their pin. Beyond the fix, the union of every package
the bank can add plus what create-next-app ships was resolved with `npm install --package-lock-only`
in one throwaway `package.json`: it resolves, so no third conflict waits on another path today.
That resolve is cheap (15 seconds, no install) and is the check to run before a publish.

## Bank gaps, across the five

Questions the ideas needed and the bank does not ask (who the users are was added on 2026-11-28
as `pm.audience`): data sensitivity (health, finance) driving read auditing, encryption and retention; site
search; scheduling and reminders; payments the product collects for its customers as opposed to
charging them; generated documents; image processing for uploads; caching for public pages; SSO
or OIDC sign-in; background jobs and queues; backups. Each review lists the ones its idea hit.

## What to do with this

F1 to F4, F14 to F18, and F7, F9 and F10 are fixed and the examples regenerated after each
pass (five regenerations in all; the last one, with the dependency-ordered replay, also showed
that an explicit answer to an implied question must stay `answered`, which the replay now does).
F5 and F6, the bank-design findings, were fixed on 2026-11-28 with the `pm.audience` question and
the sixth regeneration; F8, the Stop hook's cost, the same day with the `slow` mark and the
seventh; F13, the Vitest pin, on 2026-11-29 with no regeneration, since the examples carry no
`package.json`; F19, the first finding of the option matrix, the same day; F24, the ESLint 10 peer
conflict, and F25, two `latest` packages disagreeing about a third, on 2026-12-09, both found by
installing the packed tarball and running it as a user would.
Nothing stands. F11 and F12 were observations, not defects. The matrix (`npm run matrix`) is the
verification step to run after a bank or template change from now on, on a fresh scaffold cache;
a run from the packed tarball is the step before a publish.
