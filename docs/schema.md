# Question bank schema

One YAML file per domain in `questions/`. Files load in filename order. The machine-readable
schema is `schema/domain.schema.json`; `npm run validate` checks every file against it and
checks cross-references.

## Domain file

```yaml
domain: product-engineering        # kebab-case id, unique
title: Product engineering
order: 10
gate:                              # omit for always-on domains (security)
  id: pe.gate
  prompt: Which architecture decisions do you want to handle now?
  skip_note: Safe minimums applied. Revisit with `create-claude-app revisit product-engineering`.
rules: []                          # always-on rules, used by domains without questions
checks: []                         # always-on checks, same
questions: [...]
```

The gate is a multiselect, not a yes/no. It lists every question in the domain by its `topic`,
pre-ticked by the model's select step (all ticked offline), with `all` and `skip all` shortcuts.
Unticked topics take their `default`. Topics already answered through `implies` from an earlier
domain are shown as answered, with the source, and are not asked again.

## Question

```yaml
- id: pe.rendering                 # <domain-prefix>.<slug>, unique across the bank
  topic: search                    # short noun shown on the domain multiselect
  prompt: Should people find your public pages through Google?
  why: >
    One or two sentences for the engineer, shown under the prompt. Technical, honest.
  phrase_hint: >
    Instruction to Muse for rephrasing. Names which words to replace with the project's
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
- value: ssr                       # kebab-case, unique within the question
  label: Yes, public pages must be indexable
  recommended: true                # exactly one option per question
  consequence: >
    One line. What this does to the codebase, in engineering terms.
  verifier: gate                   # gate | advisory
  implies:                         # optional: auto-answer other questions
    - question: do.hosting
      value: vercel
  actions: [...]
```

`implies` sets the other question's answer if that question has not yet been answered. If it
has, and the values differ, the engine records a conflict in `DECISIONS.md` and keeps the
engineer's explicit answer. Implied answers are recorded as `implied by <id>`.

## Action

Actions are the only way an answer touches the project. The set is closed; see
`docs/action-types.md`. Each action is one of:

```yaml
- type: write_file
  path: app/(public)/layout.tsx
  template: public-layout          # key in templates/MANIFEST.md

- type: merge_json
  path: package.json
  value: { ... }                   # deep-merged; arrays are unioned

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

- type: add_env
  name: DATABASE_URL
  example: postgres://user:pass@localhost:5432/app
  secret: true

- type: record_note
  text: Enable branch protection on main; this needs repository admin rights.
```

Ordering: actions run in bank order within an option, options in answer order, domains in file
order. `write_file` never overwrites a file written earlier in the same run; it records a
conflict instead. The one exception is `files` in `questions/base.yaml`, which may replace files
that `create-next-app` generated (for example `next.config.ts` and `eslint.config.mjs`), because
the base rewrites them to read from JSON fragments under `config/` that later options can
`merge_json` into. `add_rule` and `add_check` deduplicate by text and name.

## Reserved ids

- `base` is the fixed scaffold (`questions/base.yaml`), not a domain, and has no questions.
- Domain prefixes: `sec`, `pe`, `do`, `pm`, `ad`, `ds`.
