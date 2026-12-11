# vibesmith

A scaffolder that asks the product questions a coding agent never asks, before the agent writes a
line. One command, `npx vibesmith`, for Claude Code, Codex, Grok Build, Gemini CLI or Muse Code;
`create-claude-app` and its siblings are the same command with the agent chosen.

## Why it exists

Every generation of web tooling has had a wall, and a tool that took it down.

For React, the wall was the build. People learned components and state in an afternoon, then
discovered that a React application also needed Webpack, Babel, a dev server, a production bundle
and a dozen config files nobody could explain. Many gave up right there. In 2016 create-react-app
ended that with a single command: run it, and you were writing the app instead of the plumbing
around it.

Coding assistants have taken that wall down for good and raised a different one. The setup is no
longer the problem; the product is. Someone types "a marketplace where researchers sell fine-tuned
models" and has a working site within the hour. Nowhere in that sentence did anyone decide whether
Google should index the model pages, which languages the site speaks, how it charges, who
administers it, or what happens to a user's data when they close their account. So the assistant
decided, silently, one file at a time, in whatever way the next file happened to need. Those
decisions are the product. Made by accident, they come back months later as the rewrite nobody
budgeted for.

This tool asks those questions first. It reads your idea, picks the questions that apply, and
phrases each one in your project's own words, with a recommended answer and its technical
consequence spelled out. Answer all of them, a few, or none. Whatever you skip takes a safe default
and is recorded as skipped, so the decision stays visible instead of getting lost. What you end up
with is a product designed on purpose, fewer drastic changes later, a codebase that holds its
shape, and a clearer understanding of what you are actually building. create-react-app let you
skip the setup. This lets you skip the regret.

**The model asks, rules decide, hooks enforce.** Claude picks which questions apply to your idea
and phrases them in your project's words. A deterministic engine turns each answer into files,
dependencies, scripts, rules in `CLAUDE.md`, checks in CI, and hooks and permission denials in
`.claude/settings.json` that refuse the agent at the moment it tries. The model never chooses a
library, a file or a rule.

```
npx vibesmith

  Found Claude Code; the project is for it. --agent <name> picks another.
  What are you building? One line.
    a marketplace where researchers publish and sell fine-tuned models
  Project folder name                                           modelmarket

  Which business and pricing decisions do you want to handle now?
    [x] pricing   [x] trial   [x] signup   [ ] analytics   [ ] feature flags   [x] privacy   [ ] email
  How will you charge researchers?                             per seat
    → teams: implied by pricing
  ...
  Should people be able to find model pages through Google?    yes, public pages must be indexable
    → a hook refuses "use client" under app/(public); check:ssr fails on it too
  ...

  38 decisions: 17 asked, 3 implied, 14 defaulted, 4 not applicable. 29 checks, 8 hooks, 8 denials.
  BUILD_PROMPT.md written.
  Launch Claude Code in the project now with the build prompt, in plan mode?  yes
```

## Status

Built on 2026-11-10 from the research notes in `research/` and the learnings of
[create-muse-app](../create-muse-app), its sibling for Meta's Muse Code built the day before. The
two are separate repositories by decision (`docs/decisions.md` D3). Verified on 2026-11-10: a run
with every recommended answer and a run with every default both scaffold a real Next.js 16
project, install, and pass all of their generated checks; a live Claude Code session was refused
by the `"use client"` hook with the reason; and the real `claude -p` select and phrase calls
pre-tick 29 of 38 topics for the demo idea and reword questions in its vocabulary
(`docs/claude-code.md`, "What was verified"). On 2026-11-16 five use cases were replayed from
answer files and reviewed (`examples/README.md`): the engine matched every answer, and the review
found fourteen things to fix or decide. On 2026-11-17 the four engine bugs among them were fixed
(the build prompt now reaches the model over stdin, check names cannot collide, "unit tests only"
really drops Playwright, soft delete works on SQLite through `db/dialect.ts`) and the five examples
regenerated. A second pass the same day ported every schema template to `db/dialect.ts`, so SQLite
projects get SQLite schemas, and fixed the OpenAPI, WebSocket, i18n and starter-page templates that
failed their own gates on fresh scaffolds. On 2026-11-26 replay became dependency-ordered and
honest about defaults, implications gained `accepts`, headless calls stopped carrying the user's
MCP servers, and the one async transaction left for SQLite was removed. On 2026-11-28 the bank
gained the two design changes the review asked for (F5, F6): a "who is this for" question whose
team and just-me answers imply the internal-tool and personal-tool decisions, an internal pricing
answer, a shared-workspace tenancy answer, a sanctioned public read for single-user tenancy, and
labels that no longer assume a SaaS (`docs/decisions.md` D18). The same day the Stop hook stopped
running the whole check suite at every turn end: checks that need a browser, a container or the
network are marked slow in the bank and run in `npm run check` and CI, while the hook runs
`npm run check:fast` (D19). On 2026-11-29 the Vitest pin moved to major 5, so a fresh scaffold
passes its own `npm audit` gate (D20). The same day the option matrix (`npm run matrix`) became the
verification step after a bank or template change: every option against both bases, offline in
seconds or with every fast check run on a shared install (D21). On 2026-12-09 the package took its
published name, `@vibesmith/claude`, with `create-claude-app` as the command it installs
(D22 for the layout, D23 for the name); the tarball was built, installed into a clean prefix and
run end to end from there before the first publish. Published as `0.1.0-alpha.1` the same day
(D23) and verified from the registry with a clean `npx`. Later that day the core was extracted
inside the repository (`docs/roadmap-core.md` phase 1, D24): every agent-specific file moved under
`src/adapters/claude-code/`, the engine reaches the agent through five named interfaces and a
capability row, a `blocked` option degrades to `gate` plus a rule on an agent that cannot enforce
it, and `--agent claude` is the one valid value of the flag the router will grow. Nothing a user
sees changed, and a test compares the two runs. Later still, the other four agents arrived (D25,
`docs/agents.md`): `--agent codex|grok|gemini|muse` writes the same project with that agent's
hooks file, context file and skills folder, every hook script unchanged behind one shim, with the
facts checked against each vendor's documentation and the unverified ones listed. The bank stopped
naming Claude's files in the same pass. On 2026-12-11 the bare command learned to find the agent
on its own, and the packages took their final shape: `@vibesmith/cli` holds the code and every
command, bare `vibesmith` is the `npx` entry, and the five scoped agent names are thin aliases
under `packages/` (D27, D28). All seven published as `0.1.0-alpha.4` and verified from the
registry.

## Install

```bash
npx vibesmith                          # finds the coding agent you have, asks what you are building
npx vibesmith <name> "<idea>"          # the same with both given up front, for scripts
npx vibesmith --codex                  # for one agent in particular (--claude, --grok, --gemini, --muse)
npm install -g @vibesmith/cli          # then: vibesmith, create-claude-app, create-codex-app, …
npx @vibesmith/codex                   # the same as create-codex-app, one bin per scoped alias
```

`vibesmith` is the command; with no flag it looks for the agents' binaries and uses the one it
finds, asks when there are several, and writes an agent-free project with `AGENTS.md` and no hooks
when there are none. The code and every command live in `@vibesmith/cli`; bare `vibesmith` and
`@vibesmith/claude`, `@vibesmith/codex`, `@vibesmith/grok`, `@vibesmith/gemini` and
`@vibesmith/muse` are thin aliases of it, one command each (D28, `docs/naming.md`). The bare
`create-<agent>-app` names on npm belong to other people's placeholders, so those commands come
from `@vibesmith/cli` or the scoped aliases. To work from a clone:

```bash
npm install
npm run dev -- <name> "<idea>"                                      # interactive
npm run dev -- demo "a model marketplace" --yes --depth thorough    # no prompts
npm run dev -- demo "a model marketplace" --dry-run                 # plan only
npm run check                                                       # validate bank, docs, types, tests
```

Flags: `--depth quick|standard|thorough`, `--yes`, `--domains pm,ad,ds,pe,do`,
`--answers decisions.json` (replay; what the file does not answer is defaulted, or recommended with
`--yes`), `--dry-run`, `--offline`, `--no-scaffold`, `--no-install`, `--build`, `--dir`,
`--agent claude|codex|grok|gemini|muse` (or `--codex`, `--grok`, …; with neither, auto-detect).
Personal defaults:
`~/.config/vibesmith/defaults.yaml` with `{ "<question id>": { default, recommended } }`.

Model: if the chosen agent's binary is installed (`claude`, `codex`, `grok`, `gemini`, `muse`; or
`CLAUDE_BIN`, `CODEX_BIN`, … names it), the three model steps run through it headless with your
existing login; otherwise, or with `--offline`, the run is offline with generic wording. The model
never decides anything; the run works without it.

## Agents

One bank and one engine; the agent is an adapter (`docs/agents.md`, `docs/roadmap-core.md`).

| `--agent` | Rules file | Hooks | Skills | Hand-off |
| --- | --- | --- | --- | --- |
| `claude` | `CLAUDE.md` (+ `AGENTS.md` pointer) | `.claude/settings.json`, scripts in `.claude/hooks/` | `.claude/skills/` | `claude --permission-mode plan` |
| `codex` | `AGENTS.md` | `.codex/hooks.json`, scripts in `.codex/hooks/` | `.agents/skills/` | `codex --sandbox read-only` |
| `grok` | `AGENTS.md` | `.grok/hooks/vibesmith.json`, scripts in `.grok/hooks/vibesmith/` | `.agents/skills/` | `grok --trust --plan` |
| `gemini` | `GEMINI.md` (+ `AGENTS.md` pointer) | `.gemini/settings.json`, scripts in `.gemini/hooks/` | `.agents/skills/` | `gemini --approval-mode plan -i` |
| `muse` | `AGENTS.md` | `.muse/hooks.json`, scripts in `.muse/hooks/` | `.agents/skills/` | `muse --trust-workspace` |

The hook scripts are the same files for every agent. Every agent except Claude Code gets a shim
beside them that translates its payload and enforces the permission denials before any tool runs,
so the blocked tier holds everywhere. Codex, Grok Build, Gemini CLI and Muse Code load project hooks
only once you trust the folder; the generated rules file says how. Those four were built from the
vendors' documentation on 2026-12-09 and not yet run against the binaries; `docs/agents.md` lists
what a first run must confirm. `bin/create-<agent>-app.mjs` presets the flag; `@vibesmith/cli`
installs all five commands and `vibesmith` itself, and `packages/` holds the one-bin aliases.

## Website

`site/` is a one-page static site that tells how the tool works: the run as a terminal transcript,
the five steps as boxes that light up in order, the three tiers with a hook refusing a call, the
agents table, the generated tree and the create-react-app story. Plain HTML, CSS and a little
script; light and dark; motion only where the browser allows it. Preview it with
`python3 -m http.server 8765 --directory site`. It deploys to GitHub Pages through
`.github/workflows/pages.yml`, run by hand from the Actions tab after Pages is enabled with
"GitHub Actions" as its source; the address (`ozanilbey.github.io/vibesmith`, later
`vibesmith.dev` or `vibesmith.js.org`) is still open (D23).

## Layout

Every source file opens with a one-line header naming its role and what it is for: `Entry`,
`Engine`, `Agent adapter`, `Model adapter`, `Shell`, `Types`, `Bank script`, `Example tool` or
`Tests`. Inside, `// Modules` labels the imports and a short label opens each block of related
functions, so a file reads top to bottom as a table of contents.

| Path | What |
| --- | --- |
| `src/` | the engine, which knows no agent: `bank.ts` load and validate, `resolve.ts` the pure state machine, `apply.ts` actions to a plan and the degradation rule, `materialize.ts` plan to disk, `aggregate.ts` the rules file, DECISIONS.md and friends, `prompts.ts` what is said to the model, `templates.ts`, `scaffold.ts`, `cli.ts` |
| `src/adapters/` | `types.ts` the five interfaces (model, enforcement, context writer, hand-off, capability row); `none.ts` the null agent and the offline model; `index.ts` the registry behind `--agent` |
| `src/adapters/claude-code/` | the only folder that knows Claude Code: `model.ts` the `claude -p` transport; `index.ts` the `.claude/settings.json` hooks and permissions format, the `CLAUDE.md` rendering, the `claude` launch and the capability row |
| `packages/` | the six thin alias packages, bare `vibesmith` and `@vibesmith/<agent>`: a manifest, a one-line bin that imports `@vibesmith/cli/cli` (the agent ones preset `--agent`), a short README |
| `site/` | the website: one static page (`index.html`, `styles.css`, `main.js`), no build step; `.github/workflows/pages.yml` deploys it to GitHub Pages by hand once Pages is enabled |
| `src/adapters/{codex,grok,gemini,muse}/` | the same two files per agent; `shim.ts` the Claude-shaped hooks file they share and the shim installer; `transport.ts` spawning a binary and reading JSON out of its output |
| `questions/*.yaml` | the bank: base scaffold, always-on security, five gated domains |
| `templates/*.tpl` | one file per `write_file` or `add_hook` key; `MANIFEST.md` is generated |
| `schema/domain.schema.json` | the bank's JSON schema |
| `scripts/` | `validate.mjs` (schema and cross-reference checks), `build-docs.mjs` (generated docs) |
| `tests/` | resolver, apply and materialize, model adapter with a fake `claude` binary, CLI end to end |
| `docs/` | design, flow, schema, action types, Claude Code specifics, demo, decisions; generated `bank.md` and `defaults.md` |
| `examples/` | five use cases replayed from `answers.json`, their generated documents, a review of each, and the findings (`examples/README.md`) |
| `research/` | pre-build notes written before and during the Muse build; superseded by `docs/` where they differ |

| Read | For |
| --- | --- |
| [docs/design.md](docs/design.md) | the idea, the shape, non-goals |
| [docs/flow.md](docs/flow.md) | how a run works, step by step |
| [docs/claude-code.md](docs/claude-code.md) | transport, hooks schema and its source, hand-off, revisit skill, what was verified |
| [docs/bank.md](docs/bank.md) | the bank, readable (generated) |
| [docs/defaults.md](docs/defaults.md) | what a skipped domain decides (generated) |
| [docs/schema.md](docs/schema.md), [schema/domain.schema.json](schema/domain.schema.json) | YAML schema for the bank |
| [docs/action-types.md](docs/action-types.md) | the ten action types and the three verifier tiers |
| [templates/MANIFEST.md](templates/MANIFEST.md) | every template key (generated) |
| [docs/demo.md](docs/demo.md) | demo script |
| [docs/decisions.md](docs/decisions.md) | decisions about this project |
| [docs/naming.md](docs/naming.md) | package names, commands and the scope: the candidates, the registry facts, the reasoning |
| [docs/roadmap-core.md](docs/roadmap-core.md) | the four phases from one agent to the `vibesmith` router, all done; what stays constant |

## Domains

In dependency order. Business answers imply architecture, architecture implies operations.

| Domain | Topics on its multiselect |
| --- | --- |
| Security | always on: rules, 3 checks, 2 hooks, 6 denials, no questions |
| Product management | audience, pricing, trial, signup, analytics, feature flags, privacy, email |
| Administration | roles, audit log, admin pages, impersonation, exports, moderation, deletion |
| Design | component kit, theming, tokens, typography, accessibility, responsive, storybook |
| Product engineering | SEO, sign-in, teams, database, uploads, realtime, languages, public API |
| DevOps | CI, hosting, previews, migrations, observability, pre-commit, stop check, testing, dependency updates |

The run opens with your one-line idea. Each domain then shows its topics, pre-ticked by what the
model thinks applies to the idea. Unticked topics take safe minimums anyway, recorded as
`defaulted, not asked`. Topics already decided by an earlier answer show as implied. However
many questions you answer, it decides.

## Three tiers

Every option says how it is enforced: `blocked` (a PreToolUse hook exits 2 with the reason, or a
`permissions.deny` rule), `gate` (a `check:*` script fails), `advisory` (a line in `CLAUDE.md`).
The validator refuses a label without its mechanism. The gates protect themselves: a hook refuses
edits to `check:*` scripts, to `.claude/settings.json` and to the hook scripts. To change a
decision, the generated project carries a `revisit-decision` skill that re-asks the question and
applies the delta.

## Working on the bank

```bash
npm run validate      # schema + cross-reference checks
npm run build:docs    # regenerate MANIFEST.md, defaults.md, bank.md
npm run check         # both, and fail if generated docs are stale; then typecheck and tests
```

Edit `questions/*.yaml`. The validator rejects duplicate ids, a question without exactly one
recommended option, a default that is not an option, `requires` or `implies` pointing at unknown
questions, a `gate` option that adds no check, a `blocked` option without a blocking hook or
denial, and a blocking hook on an option that is not marked blocked.
