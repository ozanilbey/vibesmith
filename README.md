# create-claude-app

The first package of **vibe-cli**: a scaffolder that asks the product questions a coding agent
never asks, before the agent writes a line.

## Why it exists

When React took off, people who wanted to build with it learned the library and then found they
could not build an application: Webpack, Babel, the dev server and the production build stood
between them and a running page. create-react-app removed that wall. One command, and you started
on the app itself instead of on the setup.

Today everyone builds with a coding assistant, and the wall has moved. The assistant handles the
setup; what nobody knows any more is how to build a product. A prompt says "a marketplace for
fine-tuned models" and nothing about whether Google should index the model pages, which languages
it serves, how it charges, who administers it, what happens to a user's data when they leave. The
assistant decides each of those silently, in the middle of a build, in whichever way the next
file happens to need, and the cost arrives months later as a rewrite.

This tool asks those questions up front, in the words of your idea, with a recommended answer and
the technical consequence of each. You can answer them all, a few, or none: whatever you skip
takes a safe default, written down as such. Either way you end up with a better product, fewer
drastic changes later, a steadier codebase, and a clearer idea of what you are actually building.

**The model asks, rules decide, hooks enforce.** Claude picks which questions apply to your idea
and phrases them in your project's words. A deterministic engine turns each answer into files,
dependencies, scripts, rules in `CLAUDE.md`, checks in CI, and hooks and permission denials in
`.claude/settings.json` that refuse the agent at the moment it tries. The model never chooses a
library, a file or a rule.

```
npx @vibe-cli/create-claude-app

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
published name, `@vibe-cli/create-claude-app`, with `create-claude-app` as the command it installs
(D22 for the layout, D23 for the name); the tarball was built, installed into a clean prefix and
run end to end from there before the first publish.

## Install

```bash
npx @vibe-cli/create-claude-app                      # asks what you are building, then the folder name
npx @vibe-cli/create-claude-app <name> "<idea>"      # the same with both given up front, for scripts
npm create @vibe-cli/claude-app <name> "<idea>"      # the same, through npm's initializer rule
npm install -g @vibe-cli/create-claude-app           # then: create-claude-app <name> "<idea>"
```

The bare `create-claude-app` name on npm belongs to someone else's empty placeholder, so the
package lives in a scope with its future siblings for other agents; the command you type is
`create-claude-app` either way. The scope shown here is not final: the `vibe-cli` organisation
turned out to be taken on npm, and the candidates are in `docs/naming.md`. Until the first
publish, work from a clone:

```bash
npm install
npm run dev -- <name> "<idea>"                                      # interactive
npm run dev -- demo "a model marketplace" --yes --depth thorough    # no prompts
npm run dev -- demo "a model marketplace" --dry-run                 # plan only
npm run check                                                       # validate bank, docs, types, tests
```

Flags: `--depth quick|standard|thorough`, `--yes`, `--domains pm,ad,ds,pe,do`,
`--answers decisions.json` (replay; what the file does not answer is defaulted, or recommended with
`--yes`), `--dry-run`, `--offline`, `--no-scaffold`, `--no-install`, `--build`, `--dir`. Personal defaults: `~/.config/create-claude-app/defaults.yaml` with
`{ "<question id>": { default, recommended } }`.

Model: if `claude` is installed (or `CLAUDE_BIN` names it), the three model steps run through
`claude -p` with your existing login; otherwise, or with `--offline`, the run is offline with
generic wording. The model never decides anything; the run works without it.

## Layout

Every source file opens with a one-line header naming its role and what it is for: `Entry`,
`Engine`, `Agent adapter`, `Model adapter`, `Shell`, `Types`, `Bank script`, `Example tool` or
`Tests`. Inside, `// Modules` labels the imports and a short label opens each block of related
functions, so a file reads top to bottom as a table of contents.

| Path | What |
| --- | --- |
| `src/` | the engine: `bank.ts` load and validate, `resolve.ts` the pure state machine, `apply.ts` actions to a plan, `materialize.ts` plan to disk, `aggregate.ts` CLAUDE.md and friends, `templates.ts`, `scaffold.ts`, `cli.ts` |
| `src/model/` | `index.ts` the adapter interface, the three prompts, normalizers and the offline adapter; `claude-code.ts` the `claude -p` transport |
| `src/enforce/` | `index.ts` the `AgentAdapter` interface and the null adapter; `claude-code.ts` the only file that knows the `.claude/settings.json` hooks and permissions format, the `CLAUDE.md` rendering and the `claude` launch |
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
| [docs/roadmap-core.md](docs/roadmap-core.md) | what comes after: one core, Muse and Codex adapters, a `create-vibe-app` router |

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
