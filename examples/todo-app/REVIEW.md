# Review: todo-app

Idea: *a personal todo app I run on my laptop*. Persona: one engineer, one machine, no other
users. The smallest path through the bank. Run on 2026-11-16 with Claude attached,
`--answers answers.json --depth thorough --no-scaffold --no-install`, and again on 2026-11-17 after
F1 to F4 were fixed; the documents in this folder are from the second run.

Result: 38 decisions, 24 answered, 1 implied, 0 defaulted, 13 not applicable. 10 checks, 4 hooks,
8 denials, 41 files. Finding ids (F1, F2, ...) are defined in `../README.md`.

## 1. Answer fidelity

Pass. Every one of the 24 answers is recorded with the value given and status `answered`
(`node examples/check.mjs todo-app`). The 13 not-applicable decisions are exactly the ones
`pe.auth=none` rules out: pricing, trial, signup, privacy, roles, audit, admin pages,
impersonation, exports, moderation, tenancy, plus previews and migrations through `do.hosting=none`
and `pe.database=sqlite`. `do.hosting=none` is recorded as implied by `pe.database`, as the
option promises. No conflicts.

## 2. Enforcement fidelity

Pass both ways (`node examples/expect.mjs todo-app <tree>`): 30 rules, 3 decision checks, 4 hooks,
8 denials and 27 decision files expected from the YAML are all present, and `CLAUDE.md` and
`.claude/settings.json` carry nothing that no decision produced. The hooks are the three always-on
ones plus the blocking Stop hook from `do.stop-check=block`. No `"use client"` hook, correctly,
since rendering is `spa`.

## 3. Build prompt

First run: the offline template although the run reported `model: claude-code` (F1); it told the
agent to add "authorization and audit calls where the rules require them" in a project with no
accounts. Second run: the model's, 7,355 bytes. It names the `todos` columns, keeps every mutation
a server action followed by `router.refresh()`, repeats the new consequence text ("No scheduler is
wired, so rows are kept until one is added") and makes the final message name that gap, says
"Unit tests only. Vitest, no Playwright" and forbids adding browser tests, and ends with a
keyboard-only pass and the desktop-width notice. It contradicts no decision and adds no feature a
decision ruled out. Compared with the comparison prompt generated over stdin on 2026-11-16, it no
longer proposes running the purge at server start, because the template now says what happens.

## 4. Technical judgment

- **The bank describes this product in SaaS words (F6).** `pe.auth=none` is labelled "No
  accounts, it is a public tool" and `pe.rendering=spa` "No, it is an app behind a login". Neither
  is true of a private local tool, and both labels land in `DECISIONS.md` and the build prompt.
  The `spa` consequence talks about marketing and auth pages and a robots.txt that disallows the
  app; the robots file is written (`app/robots.ts`).
- **The purge job could not run here (F4, fixed).** First run: `ad.deletion=soft` wrote
  `app/api/cron/purge/route.ts` with Postgres SQL (`now() - make_interval(...)`, `db.execute`), so
  on SQLite the query would not even typecheck. Second run: `pe.database=sqlite` writes
  `db/dialect.ts` and the soft-delete files import `timestampColumn`, `now`, `daysAgo` and `run`
  from it; the purge route's header says nothing calls it until a scheduler does. Soft delete is
  the right answer for a todo app (undo), and now it compiles on this database.
- **Always-on security is half inert.** Rate-limited auth endpoints, HSTS, CSP and the secrets
  denials cost nothing here, but `check:audit` (`npm audit`) runs in the blocking Stop hook, so
  every turn end now needs the network.
- **Playwright was installed for nothing (F3, fixed).** First run: `@playwright/test` and
  `playwright.config.ts` came with the base scaffold although no check used them. Second run:
  neither is present; `do.testing=unit-e2e` owns them now.
- **The recommended column would have been wrong here.** The ★ answers (Postgres, email and
  password, teams, seat pricing) describe a SaaS. For a small tool the safe-minimum defaults are
  closer; the model's select step is what should keep those questions off the screen.
- The rest fits: Drizzle over a local SQLite file, no CI, no logger, a blocking Stop hook so the
  one person at the keyboard never ends a turn with a red check, system theming at near-zero cost.

## 5. Bank gaps

- "Who is this for: just me, my team, the public" would resolve the `pe.auth` and `pe.rendering`
  labels and let security skip the auth-only rules.
- Backups. For a laptop tool with one SQLite file, data loss is the real risk; nothing asks.
- A scheduler question, or `ad.deletion=soft` adapting the purge to the database and hosting.

## 6. Full offline scaffold

Run after each replay with the same answers and `--offline`, with create-next-app and
`npm install` (Next 16.4.x), then every `check:*` script by hand.

First run (2026-11-16): 8 of 10 pass. The two failures:

- `check:types`: `Property 'execute' does not exist on type 'BetterSQLite3Database'` in
  `lib/soft-delete.ts` (twice) and `app/api/cron/purge/route.ts`. F4 confirmed: the soft-delete
  templates were written for the Postgres driver, and `soft` is the default for `ad.deletion`.
- `check:audit`: `npm audit` reports 17 vulnerabilities including two critical in `tinypool`
  (a Vitest dependency); the fix is a Vitest major (F13).

Second run (2026-11-17): 9 of 10 pass. `check:types` and `check:soft-delete` pass with the
dialect module (F4 fixed end to end), `@playwright/test` is not installed and
`playwright.config.ts` is not written (F3). The one failure is `check:audit` again, now 32
vulnerabilities (2 critical) through Vitest's dependency tree (F13).

## Verdict

The engine did exactly what the answers said in both runs. The Postgres-only template that failed
typecheck on the first full scaffold is fixed (section 6 has the second scaffold); the remaining
gaps are the bank's vocabulary (F6) and the always-on `npm audit` gate (F13).
