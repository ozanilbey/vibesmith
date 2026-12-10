# Question bank schema

One YAML file per domain in `questions/`. Files load in filename order. The machine-readable
schema is `schema/domain.schema.json`; `npm run validate` checks every file against it and
checks cross-references.

## Domain file

```yaml
domain: product-engineering        # kebab-case id, unique
title: Product engineering
order: 40
gate:                              # omit for always-on domains (security) and the base
  id: pe.gate
  prompt: Which architecture decisions do you want to handle now?
  skip_note: Safe minimums applied ...
rules: []                          # always-on rules
checks: []                         # always-on checks
hooks: []                          # always-on add_hook actions
denies: []                         # always-on deny_permission actions
files: []                          # always-on write_file actions (base may replace scaffold files)
env: []
dependencies: []
scaffold: []                       # base.yaml only: the create-next-app command
questions: [...]
```

The gate is a multiselect, not a yes/no. It lists every question in the domain by its `topic`,
pre-ticked by the model's select step (all ticked offline), with `all` and `skip all` shortcuts.
Unticked topics take their `default`. Topics already answered through `implies` from an earlier
domain are shown as already decided, with the source, and are not asked again.

## Question

```yaml
- id: pe.rendering                 # <domain-prefix>.<slug>, unique across the bank
  topic: SEO                       # short noun shown on the domain multiselect (max 24 chars)
  prompt: Should people find your public pages through Google?
  why: >
    One or two sentences for the engineer, shown under the prompt. Technical, honest.
  phrase_hint: >
    Instruction to the model for rephrasing. Names which words to replace with the project's
    own vocabulary. Never changes values, defaults or actions.
  requires:                        # optional: only ask when another answer matches
    question: pe.auth
    in: [email-password, magic-link]
  default: ssr                     # the safe minimum, applied when skipped (see defaults.md)
  options: [...]
```

`requires` may point forward, at a question in a later domain. When the engine reaches a
question whose `requires` target is still unanswered, it pulls that target forward and asks it on
the spot, saying why ("asked now because pricing depends on it"). A question whose `requires` is
not met is neither asked nor defaulted; it is recorded as `not applicable`.

Domain order is by dependency, not by title: product management, administration, design, then
product engineering, then devops. Business answers imply architecture (seat pricing implies
teams), and architecture answers imply operations (WebSockets imply a container), so later
domains shrink when earlier ones were answered.

## Option

```yaml
- value: ssr                       # kebab-case, unique within the question; never yes/no/on/off
  label: Yes, public pages must be indexable
  recommended: true                # exactly one option per question
  consequence: >
    One line. What this does to the codebase, in engineering terms.
  verifier: blocked                # blocked | gate | advisory
  implies:                         # optional: auto-answer other questions
    - question: do.hosting
      value: vercel
      accepts: [docker]            # optional: earlier answers that satisfy it without a conflict
  suppress:                        # optional: veto matching actions of every other chosen option
    checks: '^playwright( |$)'     # regular expression over add_check commands
    files: '\.spec\.ts$'           # over write_file paths
    packages: playwright           # over add_dependency package names
    why: browser tests are out of scope by decision
  actions: [...]
```

`implies` sets the other question's answer if that question has not yet been answered. If it
has, and the values differ, the engine records a conflict in `DECISIONS.md` and keeps the
engineer's explicit answer, unless the earlier value is in `accepts`: a stronger answer than the
implied one (fine-grained permissions where teams need roles) is then simply kept. Implied answers
are recorded as `implied by <id>`. An implication into a question whose `requires` is already
unmet is skipped, and an implied answer whose gate a later answer rules out becomes
`not applicable`, together with what it implied in turn, as if the gate had been decided first.

`suppress` lets one answer drop what other answers would add. The engine gathers every chosen
option's `suppress` before it applies any action, so a late domain can veto an early one. Each
dropped check, file or package is recorded as a note on the decision that wanted it, in
`DECISIONS.md`, with `why` and the vetoing decision; a gate whose check was dropped holds as
advisory. `do.testing=unit` uses it to keep Playwright out of a project that chose unit tests
only.

The validator ties `verifier` to actions: `blocked` needs a blocking `add_hook` or a
`deny_permission` and nothing weaker may carry one; `gate` needs an `add_check`.

## Action

Actions are the only way an answer touches the project. The set is closed; see
`docs/action-types.md`. Each action is one of:

```yaml
- type: write_file
  path: app/(public)/layout.tsx
  template: public-layout          # key in templates/MANIFEST.md, file templates/<key>.tpl

- type: merge_json
  path: config/next.json
  value: { output: standalone }    # deep-merged; arrays are unioned

- type: add_dependency
  packages: [better-auth]
  dev: false

- type: add_script
  name: db:migrate
  command: drizzle-kit migrate

- type: add_rule
  text: Every database query is scoped by organisation id. No exceptions.

- type: add_check
  name: tenancy                    # becomes `check:tenancy` and a CI step
  command: vitest run tests/tenancy
  stage: ci                        # ci | precommit | both
  slow: true                       # optional: needs a browser, a container runtime or the network;
                                   # in `npm run check` and CI, not in `check:fast` or the Stop hook

- type: add_env
  name: DATABASE_URL
  example: postgres://user:pass@localhost:5432/app
  secret: true

- type: record_note
  text: Enable branch protection on main; this needs repository admin rights.

- type: add_hook
  event: PreToolUse                # PreToolUse | PostToolUse | Stop | SessionStart | UserPromptSubmit
  matcher: Edit|Write              # tool names for tool events; "*" for the others
  script: hook-no-client-in-public # template key, rendered to .claude/hooks/<script>.sh
  blocks: true                     # exits 2 with the reason on a violation

- type: deny_permission
  rule: Read(./.env)               # Claude Code permission rule syntax
```

Ordering: actions run in bank order within an option, options in answer order, domains in file
order. `write_file` never overwrites a file written earlier in the same run; it records a
conflict instead. The one exception is `files` in `questions/base.yaml`, which may replace files
that `create-next-app` generated (for example `next.config.ts` and `eslint.config.mjs`), because
the base rewrites them to read from JSON fragments under `config/` that later options can
`merge_json` into. `add_rule`, `add_check`, `add_hook` and `deny_permission` deduplicate.

YAML pitfalls the validator catches late: a plain scalar containing `: ` becomes a nested key
(quote it), and bare `yes`/`no`/`on`/`off` parse as booleans (never use them as values).

## Words: `{{placeholders}}` for the agent's files

The bank names no agent. Where a path or a text must name the agent's own files, it uses a
placeholder that the adapter fills when the bank is loaded (`loadBank({ words })`) and when a
template is rendered (`templateVars()`): `{{rulesFile}}` (CLAUDE.md, AGENTS.md, GEMINI.md),
`{{skillsDir}}`, `{{settingsFile}}`, `{{hooksDir}}`, `{{agent}}` (the agent's name in prose),
`{{generator}}` (the command that generated the project) and `{{package}}` (its npm package).
`{{name}}` and `{{idea}}` are the run's own variables and may stay in bank text that templates
render. Deny rules use the canonical `Tool(pattern)` syntax (`Read(./.env)`, `Edit(./{{hooksDir}}/**)`,
`Bash(git push --force*)`); Claude Code takes them as they are and every other adapter's shim
enforces them (`docs/agents.md`). Hook matchers use the canonical tool names `Edit`, `Write`,
`Bash`; adapters append their own.

## Reserved ids

- `base` is the fixed scaffold (`questions/base.yaml`), not a domain, and has no questions.
- Domain prefixes: `sec`, `pe`, `do`, `pm`, `ad`, `ds`.
