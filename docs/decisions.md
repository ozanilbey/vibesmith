# Decision log for this project

Decisions about vibesmith itself (create-claude-app until D23), newest last. Each has what was decided, why, and what
would change it. Where a decision is inherited from create-muse-app it says so; the reasoning
there still holds and is not repeated.

## D1. The model asks, rules decide, hooks enforce (2026-11-10)

Inherited from create-muse-app, with one word added. Claude selects and phrases questions and
writes the build prompt; a deterministic engine owns every consequence; Claude Code hooks and
permission denials make the strongest consequences impossible to bypass. **Why:** the value is
trust. An engineer must be able to read the bank and know exactly what an answer does, and must
be able to rely on the agent not doing what the bank forbids. **Changes if:** never; this is the
product.

## D2. The bank, domains, gates, order, depth presets and run UX are inherited (2026-11-10)

Six domains with always-on security; multiselect gates over topics pre-ticked by the model;
dependency order (product management, administration, design, engineering, devops) with
pull-forward of `requires` targets; skip means safe-minimum defaults recorded as defaulted; depth
presets and the flags `--yes --depth --domains --answers --dry-run`; review with re-answer;
single-key shortcuts; the shrinking progress estimate; config files rewritten by the base to read
JSON fragments; generated docs committed and checked. All inherited from create-muse-app
unchanged, including the question bank itself (37 questions) and its 144 templates. **Why:**
they were designed agent-agnostic on purpose and verified on a real scaffold the day before.
**Changes if:** the two tools' banks need to diverge; then the bank is forked explicitly, not
shared (see D3).

## D3. Two separate repositories, no shared package (2026-11-10)

create-claude-app is a single self-contained npm package. Nothing is imported from or shared with
create-muse-app at runtime or in tooling; the Muse repo was copied from once and adapted. **Why:**
Ozan's call. The two tools have different owners, audiences and release rhythms, and a shared
engine package would couple them before either has a second user. The cost is drift between two
copies of the templates; the benefit is that each repo is readable and shippable on its own.
**Changes if:** both tools are maintained for months and the drift becomes real work; then
extract the engine with both as consumers.

## D4. Claude Code or offline, nothing else (2026-11-10)

The model transport is `claude -p --output-format json --json-schema`, reusing the engineer's
Claude Code login. There is no API adapter, no key in `.env`, no other provider, and no model
guard (there is nothing to guard against). Offline mode is first class and tested. **Why:** the
audience already has Claude Code; a second credential path is surface area with no user. Offline
proves the model only does language and relevance. **Changes if:** someone needs to run the
questions without Claude Code installed but with a key; then an API adapter behind the same
`ModelAdapter` interface is a one-file addition.

## D5. Three verifier tiers, enforced both ways by the validator (2026-11-10)

`blocked` (a blocking `add_hook` or a `deny_permission`), `gate` (an `add_check`), `advisory`
(a `CLAUDE.md` line). Inherited from the Muse version's third tier, with two additions: the
validator also rejects a blocking hook or denial on an option not marked blocked, and
`deny_permission` counts as blocking. **Why:** the label must be exact in both directions for the
pitch to hold. **Changes if:** never.

## D6. `deny_permission` is the tenth action type; skills are plain files (2026-11-10)

A `deny_permission` action adds a rule to `permissions.deny` in `.claude/settings.json`. Claude
Code enforces denials before any hook runs and in every permission mode, so for anything a
permission pattern can express a denial is stronger and cheaper than a hook. The research notes
proposed an `add_skill` type too; it was not added, because a skill is one file at a known path
and `write_file` already does that. **Why:** keep the action set as small as the bank needs.
**Changes if:** skills need per-skill supporting files; then an `add_skill` that copies a
directory earns its place.

## D7. Hooks and denials merge into `.claude/settings.json`; scripts under `.claude/hooks/` (2026-11-10)

The settings file is JSON, so it goes through the same `merge_json` path as the config fragments:
an existing file keeps its entries, arrays union, a second run is idempotent. Hook commands use
`"$CLAUDE_PROJECT_DIR"/.claude/hooks/<script>.sh`. Non-tool events get no `matcher`. The format
is confirmed against the Claude Code docs and cited in `docs/claude-code.md`. **Why:** the
learnings predicted this would be the one real advantage over the Muse version, and it was.
**Changes if:** Claude Code changes the hooks schema; only `src/adapters/claude-code/index.ts` moves.

## D8. `CLAUDE.md` is the rules file; `AGENTS.md` points at it and imports the framework notes (2026-11-10)

Claude Code loads `CLAUDE.md` and ignores `AGENTS.md` when both exist, unless `CLAUDE.md` imports
it with `@AGENTS.md`. So `CLAUDE.md` carries the rules, checks, hooks and denials, and opens with
`@AGENTS.md`; `AGENTS.md` is a short pointer for other agents followed by create-next-app's own
notes. **Why:** one source of truth that Claude Code is guaranteed to read, without losing
Next's notes or other agents. **Changes if:** Claude Code starts reading both by default; then
the import line goes.

## D9. Promotions from advisory to blocked (2026-11-10)

Every advisory option in the bank was reviewed against the question "can a hook or a denial make
this impossible for the agent?". Promoted:

- `do.precommit=husky`: `hook-no-verify` refuses `git commit --no-verify`, `-n`, `HUSKY=0` and
  `core.hooksPath` changes. Was advisory because a person can bypass hooks; the agent now cannot.
- `do.migrations=on-deploy`: `hook-no-edit-migrations` refuses any Edit of a file under
  `drizzle/` and any Write to an existing one. Was advisory because "runs on deploy" cannot be
  tested locally; the rule that matters, never change an applied migration, is now enforced.

Added as always-on, with no question, because no product answer makes them optional:

- Security: `Read(./.env*)` denials for the files Next.js loads (`.env.example` stays readable);
  `hook-safe-shell` refuses `curl | sh` and force pushes.
- Base: `hook-protect-gates` refuses changing or removing a `check:*` script, editing
  `.claude/settings.json` or `.claude/hooks/`, and shell rewrites of those files; denials for the
  two paths double it.

Not promoted, with the reason: `pe.uploads=none` (writing to `public/` has legitimate uses),
`pe.realtime=none` (a polling loop is not a pattern), `pe.api=none`, `pe.auth=none`,
`do.hosting=vercel` (fuzzy intent), `pe.rendering=spa`, `ad.deletion=hard`, `do.ci=none`,
`do.testing=unit`, `pe.i18n=single`, the design options, the product-management options and the
`none` options generally: nothing concrete to refuse. **Why:** a hook must be exact or it is
noise. **Changes if:** a false positive shows up in use; the hook's regex is the only thing to
fix, and a false positive costs one retry.

## D10. A Stop hook question in devops: `block` recommended, `warn` default (2026-11-10)

`do.stop-check` adds a Stop hook that runs `npm run check`. `block` exits 2 and keeps the turn
going with the failing output (Claude Code caps this at eight refusals); `warn` exits 1 so the
failure shows in the transcript and the turn ends. **Why:** the learnings asked for it; blocking
is the cautious-engineer answer and so is recommended, while the safe minimum when skipped is the
one that cannot trap anyone, so `warn` is the default. **Changes if:** the full check is too slow
to run on every turn end in practice; then the hook runs only the fast checks and CI runs the rest.
It was (D19).

## D11. The revisit skill replays `--answers` instead of editing in place (2026-11-10)

`.claude/skills/revisit-decision/SKILL.md` is always written. It re-asks one question, records the
new value in `decisions.json`, replays it into a scratch folder with `--answers --no-scaffold
--no-install`, and copies the delta. The gate-protection hook refuses the agent's edits to the
settings, hooks and check scripts, so the skill hands those to the engineer. **Why:** the engine
already knows how to turn a full set of answers into files; a diff against a clean replay is
exact, where an in-place patcher would be a second engine. A `revisit` subcommand is still out of
scope, as in the Muse version. **Changes if:** the diff-and-copy step proves too manual; then a
`revisit` subcommand that writes only the delta into the existing project.

## D12. Hand-off launches `claude` in plan mode; `--build` skips it (2026-11-10)

Interactive runs offer `claude --permission-mode plan "<BUILD_PROMPT.md>"`; `--build` drops the
plan-mode flag; `--yes` and `--answers` runs print the command instead of asking. **Why:** the
audience is cautious engineers; the first thing the agent should do with a fresh scaffold is show
its plan. **Changes if:** usage shows everyone passes `--build`.

## D13. `phrase_hint` replaces `muse_hint` (2026-11-10)

The per-question instruction to the model for rewording is named for what it does, not for a
model. **Why:** the bank is agent-agnostic; a provider name in a field name was the one place it
was not. **Changes if:** never.

## D14. The engine reaches the agent through one interface; a null adapter runs it (2026-11-10)

`src/enforce/index.ts` defines `AgentAdapter`: where hook scripts land, which JSON files to
merge from hooks and denials, which context files carry the rules, which one the build prompt
names, what to ignore, whether the agent is installed, and how to launch it. `src/model/index.ts`
already defines `ModelAdapter`. `materialize()` and the CLI take the agent adapter as a parameter;
`claudeCodeAgent` (`src/enforce/claude-code.ts`) is the only implementation and `noAgent` is the
null adapter: no hooks, no denials, an agent-agnostic `AGENTS.md`, and the blocked tier recorded
in `DECISIONS.md` under "Not enforced by this agent". `offlineAdapter` is the null model. Tests
cover both nulls. **Why:** `docs/roadmap-core.md` plans to extract the agent-agnostic core and add
Muse and Codex adapters after this version has been used; keeping the Claude-specific pieces
behind an interface now makes that refactor a file move. Not built now, by the same roadmap: the
`--agent` flag, any other adapter, the `src/adapters/` layout. **Changes if:** the roadmap's phase
1 happens; then this interface is split into the four it names (enforcement, context, hand-off,
capabilities) and moves. **Changed:** 2026-12-09, D24.

## D15. `suppress`: one answer may veto what other answers add (2026-11-17)

An option may carry `suppress` with regular expressions over other options' `add_check`
commands, `write_file` paths and `add_dependency` package names, and a `why`. `buildPlan`
gathers every chosen option's `suppress` before applying any action, drops what matches, and
records a note on the decision that wanted it. `do.testing=unit` is the only user: it keeps
Playwright specs, `playwright test` checks and Playwright packages out of a project that chose
unit tests only, and `@playwright/test` with `playwright.config.ts` moved from the base to
`do.testing=unit-e2e`. **Why:** the option's text promised the demotion and nothing implemented
it (`examples/README.md`, F3); a hard-coded question id in `apply.ts` would have been the first
one, so the bank declares it. **Not built:** suppressing rules, hooks or denials; a veto of a
veto. **Changes if:** a second user of `suppress` wants a different shape, for example matching
by owner instead of by pattern.

## D16. `db/dialect.ts` is the one file that knows the SQL dialect (2026-11-17)

Each `pe.database` option writes `db/dialect.ts` (`dialect-postgres`, `dialect-sqlite`) with the
same exports: the table and column builders (`table`, `text`, `integer`, `boolean`, `json`,
`enumText`, `timestamp`, `timestampNow`, `id`, `index`, `uniqueIndex`, `primaryKey`), the
`QueryBuilder` for tests that assert on SQL, `authProvider` for Better Auth's adapter, and the SQL
helpers `now`, `daysAgo()`, `run()`, `rows()` and `runAll()` (one transaction). Every schema file
and every module owned by another decision imports from it; nothing else in `templates/` names a
Drizzle dialect, and `tests/templates.test.ts` fails if one does. The module imports the database
client lazily, inside the three helpers, never at module load: the first version imported it at
the top, which made every schema file pull in `lib/env.ts`, and the authz and tenancy tests and
`drizzle-kit generate` failed without an environment. A test guards that too. The two files are the only place where booleans
become integers, timestamps become epoch seconds and JSON becomes text on SQLite. **Why:**
`ad.deletion=soft` does not know which database was chosen, and its templates called
`db.execute` and `make_interval`, so every SQLite project with the default deletion answer failed
typecheck (F4); the same day, twenty-six more templates turned out to import `drizzle-orm/pg-core`
directly, so SQLite had Postgres schemas (F15). Both are fixed through this one module. **Not
done:** column types the bank does not use yet (decimal, arrays, enums as database types); add
them here when a template needs them. **Changes if:** a third database arrives, which is one more
dialect file and nothing else.

## D17. Replay is dependency-ordered and defaults what the file lacks (2026-11-26)

`replay()` in `src/resolve.ts` applies a decisions file's `answered` entries in `requires` order,
not file order, and `answer()` records an answer whose gate is unmet as not applicable. With
`--answers` alone the CLI asks nothing and leaves every question the file does not answer to
`finalize`, which records it as `defaulted`; `--yes` still means the recommended option. An
implication may list `accepts`, values of its target that satisfy it without a conflict. An
explicit answer in the file to a question an earlier entry already implied is recorded as
`answered`; if it disagrees with the implication it wins and the conflict is recorded, as it would
be interactively. **Why:**
the `revisit-decision` skill is a replay (D11), and the first version recorded the recommended
option as `answered` for anything missing and never checked `requires`, so a replay could say a
person decided what they did not (`examples/README.md`, F9); and exact-value implications raised
a conflict when the earlier answer was stronger than the implied one (F7). **Not built:** replaying
`implied` or `defaulted` entries (they follow from the answers again); a replay that reports which
entries it skipped. **Changes if:** the bank gets a `requires` cycle, which the validator forbids.

## D18. "Who is this for" is a question, and the bank has words for tools that are not products (2026-11-28)

`pm.audience` opens product management: customers or the public (the default, implies nothing),
my team or company (implies `pm.pricing=internal`, `pm.signup=invite`, `pe.tenancy=shared`,
`pe.rendering=spa`), just me (implies `pe.auth=none` and `pe.rendering=spa`, which makes every
account question not applicable). Three bank changes carry it: `pm.pricing=internal` adds one
rule and no billing module; `pe.tenancy=shared` writes a `lib/tenant.ts` with `requireUser()` and
no per-row scope, and the export guard reads `scope` from it instead of refusing every query;
`pe.tenancy=single` gains `withPublic()`, the one sanctioned read across owners, on tables with
an `is_public` column, with its own isolation test cases. The labels that assumed a SaaS are
reworded (`pe.auth=none`, `pe.rendering=spa`), the `pe.rendering` topic is `SEO`, and the
auth rate-limit rule moved from always-on security to the two sign-in options, since a project
with no sign-in has nothing to rate limit. Two resolver rules make implications into gated
questions safe: an implication whose target's `requires` is already unmet is skipped, and an
implied decision whose gate a later answer rules out becomes not applicable, with whatever it
implied in turn. **Why:** two of the five reviewed use cases could not use `pe.tenancy=single`
(a shared internal board, a public content site) and every label described a SaaS
(`examples/README.md`, F5, F6); a question about the audience was the one place to settle all of
it with the engine's existing `implies`. **Not built:** `shared` implying a role model (it keeps
whatever `ad.roles` decides); SSO; a `me` answer that also skips the devops questions. **Changes
if:** a fourth audience appears (a client's project, an open-source library), which is one more
option here.

## D19. The Stop hook runs the fast checks; a check that needs a browser, a container or the network is marked `slow` (2026-11-28)

A check may carry `slow: true`. The engine writes `check:fast`, every check without the mark, and
`check` as `npm run check:fast && <the slow ones>`, so `npm run check` and CI still mean everything
while both Stop hooks run `check:fast` (falling back to `check` where there is no `check:fast`).
`CLAUDE.md` says which checks are slow and that done still means all of them pass; the CI coverage
script follows `npm run <script>` references, so a check reached through `check:fast` counts as
covered; the validator rejects a `playwright`, `storybook build`, `docker` or `npm audit` command
that is not marked slow. Eleven checks are marked: the five Playwright suites, the Storybook
build, the Docker image and `npm audit`. **Why:** the replayed use cases put between ten and
twenty-seven checks behind every turn end, among them five browser suites, a Storybook build, a
Docker build that did not finish in ten minutes, and `npm audit` on the network
(`examples/README.md`, F8). A gate the agent waits minutes for on every turn is a gate it learns
to resent; one that answers in seconds is one it keeps. **Not built:** a time budget in the hook;
running the slow checks in the background; a per-project override of what counts as slow (that
is a bank change, as the check is). **Changes if:** a fast check turns out slow in practice,
which is one `slow: true` in the bank; or Claude Code gains a Stop hook timeout that makes the
distinction moot.

## D20. Vitest is pinned to major 5, so a fresh scaffold passes its own `npm audit` gate (2026-11-29)

`PINNED` in `src/materialize.ts` carries `vitest` and `@vitest/coverage-v8` at `^5` (it was `^3`,
set in the first port for a `@types/node` conflict that was lifted separately and never revisited).
**Why:** Vitest 3 and 4 pull `tinypool` and `@vitest/mocker` releases with critical advisories, so
the always-on `check:audit` (`npm audit --audit-level=high`) failed on every fresh scaffold in
every full run of the examples (F13). A gate that is red on day one teaches the agent that red is
normal. With the pin at 5 the three installed scaffolds upgraded in place and `todo-app` installed
fresh from a clean lockfile pass `check:audit`, `check:fast` and `npm run check`; four moderate
advisories in `drizzle-kit` stay below the gate. The tool's own tree carried the same two advisories
and moved to Vitest 5 too. **Not built:** auditing production dependencies only (`--omit=dev`),
which would have hidden this rather than fixed it and would let a test runner with a remote code
execution advisory stay; a periodic job that re-checks `PINNED` against a fresh scaffold, which
the roadmap already names. **Changes if:** a fresh scaffold fails `check:audit` or `check:unit`
again, which is a pin review; or Vitest stops being the scaffold's runner.

## D21. The option matrix is the verification step after a bank or template change; replay settles a missing gate first (2026-11-29)

`examples/matrix.mjs` generates one tree per option that differs from a base, against the
all-defaults and the all-recommended bases, plus named combinations, and verifies each offline
(fidelity, enforcement both ways, four structural invariants); `--check` lays each tree over one
cached create-next-app scaffold with one shared `node_modules` and runs its fast checks. Its
first run found that `replay()` treated a gate absent from the answer file as settled, so an
answer the gate's default rules out was recorded as answered (F19); its first `--check` run found
four template bugs on paths no example took (F20 to F23: a11y rules switched on that jsx-a11y
keeps off, analytics importing the plans file, impersonation importing an audit module an explicit
answer removed, the Storybook story importing the shadcn button). `replay()` now settles a
missing gate before the answer that needs it: the default under `--answers` alone, the recommended
answer under `--yes`, as the interactive run pulls a gate forward; entries whose gate is decided go
first, then the shallowest gate chain. **Why:** F14 to F17 were template bugs on paths no example
took, found by hand; the decision log had named a matrix run as the next verification step since
the Muse version. One-at-a-time against two bases covers every option in 115 trees and 13
seconds; pairs would be thousands. **Not built:** pairwise coverage; the matrix in CI (it needs
`npx tsx` per tree and, with `--check`, the network); regenerating the examples from it.
**Changes if:** a bug appears that only two non-default options together expose, which is one
more named combination, or the argument for pairs. **Learned (2026-12-09, F24):** the cached scaffold
hides drift in what create-next-app ships; a `--check` run meant to catch drift starts by deleting
`.cache/base`.

## D22. Every source file opens with a role header, and blocks are labelled (2026-11-29)

The first line of every file under `src/`, `scripts/`, `examples/*.mjs` and `tests/` names its role
from a fixed list (`Entry`, `Engine`, `Agent adapter`, `Model adapter`, `Shell`, `Types`, `Bank
script`, `Example tool`, `Tests`) and says in a sentence what the file is for and who calls it.
`// Modules` labels the imports; a short label opens each block of related declarations
(`// Selection`, `// Replay`, `// Execution`); exported functions carry a one-line doc comment.
Names were made to say what they do where they did not: `checkScripts` is `renderCheckScripts`
beside the other renderers, `render` is `fillPlaceholders` beside `renderTemplate`, `cascade` is
`applyImplications`, `settleGate` is `settleRequirement` (in the code a `gate` is a domain's
multiselect and a requirement a question's `requires`; the docs say gate for both), `sh` is
`runShell`, `bail` is
`exitIfCancelled`, `parseLoose` is `parseLooseJson`. **Why:** Ozan asked for a code base a reader
can place at a glance, in the manner of his earlier projects, where each file opens with labelled
blocks. **Not built:** a lint rule for the header; a per-function label line as in those projects
(the doc comments carry that here). **Changes if:** a file gains a second role, which is a split.

## D23. The project is vibesmith; this package is `@vibesmith/claude`; the command stays `create-claude-app` (2026-12-09)

The npm organisation `vibesmith` is Ozan's. This package is `@vibesmith/claude`, public, with
`create-claude-app` as its one `bin`, so `npm install -g` gives the bare command and
`npx @vibesmith/claude` runs it once. `prepublishOnly` runs `npm run check` and the build, so a
publish cannot ship a stale `dist`. The first publish is a prerelease under the `next` dist-tag,
and the first real project runs it before anything is tagged `latest`. The family, once the core
is extracted: `@vibesmith/cli` holds all the code and every bin (`vibesmith`, `create-vibe-app`,
`create-claude-app`, `create-codex-app`, `create-grok-app`, `create-muse-app`) for global
install; `@vibesmith/auto` (bin `create-vibe-app`, auto-select) and `@vibesmith/<agent>` are
one-bin aliases of it, because `npx` runs a package's bin only when it has exactly one. Flags:
`--agent <name>` canonical, `--claude`, `--codex`, `--grok`, `--muse` as sugar. Auto-select is the
default; with several agents installed and nobody to ask (`--yes`) it stops and names the flag.
Website: `vibesmith.dev` when bought; a free subdomain meanwhile. **Why:** Ozan wants the tool
live before he uses it on a real project, so that the real project exercises what other people
would install: the tsup bundle, the `files` list and the bank and template paths resolved from
`dist`, none of which the `tsx` dev run touches. The first such run proved the point twice over:
the bundle worked, and the fresh scaffold's `npm install` failed on two peer conflicts that every
cached verification had missed (F24, F25 in `examples/README.md`). The bare `create-claude-app`
and `create-vibe-app` names are third parties' placeholders, `vibe-cli` is a live product and an
empty organisation (neither disputable), and the "vibe + engineering" scopes (`vibengine`,
`vibeframe`, `vibebase`) are taken by other CLIs. `vibesmith` reads without explanation, says the
right thing about the product (a smith shapes raw vibes into something that holds), names no
form factor (the project will ship plugins, actions and servers as well as a CLI), and was free
as an npm scope and as `vibesmith.dev`; the full search is in `docs/naming.md`. Short package
names rather than `create-<agent>-app` because Ozan prefers them and the command carries the
convention; the only cost is the `npm create` spelling, recoverable later with long-name aliases.
**Published:** `0.1.0-alpha.1` on 2026-12-09 under the `next` tag, from Ozan's terminal with his
second factor (npm requires 2FA to publish; the browser hand-off expired once, the terminal prompt
worked). npm made it `latest` too, as it does for a package's first version, so the plain
`npx @vibesmith/claude` resolves to the alpha until a stable release replaces it. Verified from
the registry with a fresh npm cache: `npx @vibesmith/claude@next --help` and an offline
generation both work. Git tag `v0.1.0-alpha.1`. **Not built:** the other packages; the website
(GitHub Pages for now, decided 2026-12-09; the address is open); a backorder on `vibesmith.com`
(expires 2027-09-07); trusted publishing from GitHub Actions, which npm is steering publishers
towards as 2FA-bypass tokens are retired (January 2027 for publishing). **Changes if:** the bare `create-claude-app`
name is won in a dispute (deferred until the other packages exist), which adds it as a further
alias.

## Open questions

- Whether to add a `SessionStart` hook that prints the decision summary into context. `CLAUDE.md`
  already points at `DECISIONS.md`; not needed yet.

## D24. The core is extracted inside the repository; the engine knows no agent (2026-12-09)

Roadmap phase 1 (`docs/roadmap-core.md`), done the day the alpha was published and before any
second adapter exists. `src/adapters/types.ts` names five interfaces: `ModelAdapter` (select,
phrase, build prompt), `EnforcementAdapter` (where hook scripts land, which JSON files to merge),
`ContextWriter` (which files carry the rules, how the agent is told to revisit a decision, what
refuses deviations), `HandOff` (the launch command and its label) and `Capabilities` (can it block
a tool call before it runs, deny a permission statically, run a Stop hook, answer headless with
structured output). `AgentAdapter` composes them; `src/adapters/claude-code/` is the only
implementation and `src/adapters/none.ts` the null one; `src/adapters/index.ts` is the registry
behind `--agent`, with `claude` as its one value and an error that lists the valid names for any
other. The degradation rule lives in `buildPlan`, not the resolver as the roadmap guessed: the
resolver knows decisions, not hooks. A hook whose event the capability row cannot run, or a denial
on an agent that cannot deny, moves from `plan.hooks` or `plan.denies` to `plan.unenforced`; its
domain gains a rule saying the agent holds it by review and by `npm run check`; its owner gains
the note; `DECISIONS.md` prints the verifier as "blocked, held as gate on this agent" and lists
everything under "Not enforced by this agent". Nothing user-visible changed: a test runs the CLI
with and without `--agent claude` and compares the files; another greps every engine file for
the adapter folder, `CLAUDE.md`, `.claude/` and `claude -p`, and fails on any hit. **Learned:**
the standalone version had drifted toward the interfaces as the roadmap hoped, so the extraction
was a file move plus the capability row and the degradation rule; the one leak left is the bank
itself, where `questions/base.yaml` writes the revisit skill to `.claude/skills/`, denies edits to
`.claude/settings.json` and `.claude/hooks/**`, and one always-on rule names those paths. Those
move behind the adapter in phase 2, when the second agent says where its skills and settings live.
The generator's name in generated files is one constant (`GENERATOR` in `src/aggregate.ts`) and
becomes the router's name in phase 4. **Changes if:** the second adapter needs a capability the
row does not name; then the row grows and the rule learns the new event, never the bank.

## D25. Codex, Grok Build, Gemini CLI and Muse Code are adapters of the same engine; one shim carries the differences (2026-12-09)

Built the evening the core was extracted, from the vendors' documentation (every fact and its URL
is in `docs/agents.md`), because Ozan asked for every provider while away and none of the four
binaries is installed here. Each adapter is two files, `model.ts` (the headless transport) and
`index.ts` (words, capability row, hooks file, context file, hand-off), under `src/adapters/<agent>/`,
registered in `src/adapters/index.ts` behind `--agent` and its `--<agent>` sugar. All four run
Claude-shaped hooks (PreToolUse or BeforeTool, Stop or AfterAgent; exit 2 refuses with the reason on
stderr; `tool_name`, `tool_input`, `cwd` on stdin) and all read `AGENTS.md` and `.agents/skills/`,
so the hook scripts are the same files for every agent and the differences fit one shim,
`templates/hook-shim.tpl`: it maps Grok Build's camelCase fields, joins array commands, splits a
Codex `apply_patch` into one call per file, sets the project root (Muse clears the environment),
and in `deny` mode enforces the bank's canonical `Tool(pattern)` rules before any tool runs. That
last part is why every capability row is full: an agent with no hand-written static denial still
refuses the `deny_permission` tier, by hook, and the degradation rule of D24 stays unused for now.
Gemini CLI keeps `GEMINI.md` as its rules file (importing `AGENTS.md`); the other three use
`AGENTS.md` itself. Grok Build's native `[permission] deny` rules in `.grok/config.toml` are the
canonical syntax and would be stronger than the shim, but the engine merges JSON only; the first TOML
merge moves them there. **Why not wait for the binaries:** the shape of the hooks files, the tool
names and the trust requirements are documented and stable enough to build against, and a first
run per agent now has a short list to confirm (`docs/agents.md`, last section) instead of a blank
page. **Why one shim and not per-agent hook templates:** the hooks are the product; one copy means
one set of tests (`tests/hooks.test.ts`, `tests/shim.test.ts`) proves them for every agent.
**Verified:** 162 tests, including the shim against Codex, Grok Build and Gemini-shaped payloads
and a fake binary per transport; the option matrix (115 of 115); a packed tarball installed into
a clean prefix and run with `--agent codex` through the real scaffold, install and every generated
check. **Not verified:** any of the four binaries; the list is in `docs/agents.md`. **Changes if:**
a first real run contradicts a documented fact (fix the adapter and the test), or an agent appears
without hooks (then D24's degradation rule finally runs).

## D26. The website is one static page in `site/`, deployed by a hand-run workflow (2026-12-09)

Drafted the same evening, on Ozan's ask for something simple, clean, spacious and technical that
makes how the tool works clear. Shape, taken from a survey of Vite, Bun, Biome, Astro, Turborepo,
Oxc, Warp, Linear, Claude Code and uv: a headline under seven words (the three-clause principle), one
sentence under it, the install command as a copyable block with a tab per agent, two buttons, then
proof before prose (a terminal transcript that types itself in), then "how it works" as five boxes
that light up in order with the model's two touch points marked, the principle in three columns,
the three tiers with a hook refusing a call, the agents table with an honest status column, the
generated tree, the create-react-app story from the README, and the install command again. One
accent (ember orange, for the smith), system fonts, a 1100 px column, borders instead of boxes,
light and dark by system preference with a toggle, every animation behind `prefers-reduced-motion`
and an IntersectionObserver that fires once. No framework and no build step, so the page is the
source. **Deployment:** `.github/workflows/pages.yml` uploads `site/` to GitHub Pages, on
`workflow_dispatch` only, because the first run fails until Pages is enabled with "GitHub Actions"
as the source (`gh api -X POST repos/ozanilbey/vibesmith/pages -f build_type=workflow`); after one
green run the trigger becomes `push` on `site/**`. Enabling Pages publishes the page, so that step
is Ozan's. **Verified:** rendered in the app's browser at 1024 px and 375 px in both themes, no
console errors, no horizontal overflow. **Changes if:** the address is chosen (D23) or the
alias packages publish, which changes the install tabs.

## D27. `vibesmith` is the package; the scoped names are thin aliases; the bare command auto-detects the agent (2026-12-11)

The main package is the bare `vibesmith`, free on npm. It holds all the code and six bins:
`vibesmith` and one `create-<agent>-app` per agent. `npx vibesmith` works despite the six, because
npm runs the bin whose name matches the package name when a package has several; D23 planned
`@vibesmith/cli` for global install only on the belief that several bins break `npx`, and the
name-match rule removes that reason. Each `@vibesmith/<agent>` (`claude`, `codex`, `grok`,
`gemini`, `muse`) is a thin alias under `packages/<agent>/`: one `package.json`, one `bin.mjs`
that presets `--agent <name>` and imports `vibesmith/cli`, depending on `vibesmith` by a caret
range (`^0.1.0-alpha.2`; the first publish pinned the exact version, relaxed the same day so a
README fix or a patch needs no alias publish), so `npx @vibesmith/codex` resolves its one bin. The
`@vibesmith/auto` package is not needed: `vibesmith` is the auto-selecting command. The bare
`create-<agent>-app` names stay with their placeholders for now; `npm install -g vibesmith` gives
the commands locally regardless, and the dispute is deferred as before.

**Auto-detect** is built: with neither `--agent` nor a sugar flag, the run probes the five
binaries in parallel (`<bin> --version`, the same check the model transports use). One found means
use it and say so (`Found Codex; the project is for it. --agent <name> picks another.`); none means
the null agent, which writes `AGENTS.md` with no hooks and says so; several means a select prompt,
or under `--yes`, `--answers` or without a terminal, exit 1 naming the flags
(`Several coding agents installed: claude, gemini. Say which: --agent claude or --agent gemini.`).
The null agent's words are `vibesmith` now (generator and package), so an agent-free project says
`Generated by vibesmith`. The runs in the tests and the option matrix name `--claude`, so detection
stays out of them; `tests/detect.test.ts` covers the four cases with fake binaries that answer
`--version`, pointed at through `CLAUDE_BIN` and friends.

**Why:** Ozan asked (2026-12-11) to build everything in the `npx vibesmith` form first and think
about the `npx create-<agent>-app` form later, with auto-detect a must. A visitor who installs
nothing should get the right project for the agent they have without reading a flag list, and
the website already promises `npx vibesmith`. **Verified:** 173 tests; the matrix 115 of 115;
`npm pack` of `vibesmith`, `@vibesmith/codex` and `@vibesmith/claude` installed into a clean
prefix (the aliases resolve `vibesmith` from the tree, no registry), all six bins on `.bin`,
`npx vibesmith` with no agent on the path writes the agent-free project, and `npx create-codex-app`
runs the full scaffold, install and checks from there. **Published:** all six at `0.1.0-alpha.2`
under the `next` tag on 2026-12-11, from Ozan's terminal with his second factor once per package
(npm now stages a publish: a `0.0.0-stage` placeholder showed for about four minutes before the
versions appeared). npm made `vibesmith`'s first version `latest` as well. Verified from the
registry with a fresh cache: `npx vibesmith@next --help`, `npx @vibesmith/codex@next --help`
(prints `create-codex-app`), and `npx vibesmith@next` with no agent on the path writes the
agent-free project. Git tag `v0.1.0-alpha.2`. **Not built:** `@vibesmith/auto` (dropped),
long `@vibesmith/create-<agent>-app` aliases for `npm create` (still later), the bare-name dispute.
**Changes if:** a bare `create-<agent>-app` name is won, which makes that alias installable
without the scope; or an agent's `--version` stops answering, which makes detection miss it.

## D28. The code lives in `@vibesmith/cli`; bare `vibesmith` is the thin `npx` entry (2026-12-11, later)

Reverses the packaging half of D27 the same day, on Ozan's question: the command must be
`npx vibesmith`, but the package should be under the organisation. `npx vibesmith` can only run a
package literally named `vibesmith`, so the bare name must exist; D27 put the code in it, which was
a choice, not a constraint. Now `@vibesmith/cli` holds all the code and every bin (`vibesmith`,
`create-<agent>-app` for each agent; the global install), and bare `vibesmith` is a thin alias like
the agent ones: a manifest, a one-line bin named `vibesmith` that imports `@vibesmith/cli/cli`, and
a short README that points at the scope. Every alias depends on `@vibesmith/cli` by a caret range.
All seven are at `0.1.0-alpha.4`, so the family reads as one release. **Why:** the scope was
chosen as the one name that is promoted (D23), and the code under it is more consistent with that
than a bare package that shares the name; the bare package holds nothing but the entry, and
nothing is squatted because it must exist for the command either way. **Verified:** 174 tests;
`npm pack` of `@vibesmith/cli`, `vibesmith` and `@vibesmith/codex` installed into a clean prefix,
the aliases resolving `@vibesmith/cli` from the tree, `npx vibesmith` and `npx create-codex-app`
from there, and an agent-free offline run. **Published:** all seven at `0.1.0-alpha.4` on
2026-12-11 under `next` (npm refuses a prerelease without `--tag`), `latest` moved to it for
`vibesmith` and set by npm for `@vibesmith/cli` as a first version; the agent aliases' `latest`
still names alpha.2, which works. Verified from the registry with a fresh cache: `npx vibesmith`
installs the thin package plus `@vibesmith/cli` and prints the usage, `npx @vibesmith/codex@next`
prints `create-codex-app`, an agent-free offline run writes the project, and the npm page's
README heading reads `vibesmith`. Git tag `v0.1.0-alpha.4`. **Changes if:** npm lets a bare
command resolve a scoped package, which would make the bare alias unnecessary.

