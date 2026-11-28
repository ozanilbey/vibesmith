# Action types

The CLI implements these ten primitives once. The question bank uses nothing else. Keeping the
set closed is what makes the bank a readable spec: anyone can see exactly what an answer does.

| Type | Effect | Idempotent |
| --- | --- | --- |
| `write_file` | Render a template to a path. Fails softly (recorded conflict) if the path was already written this run. | yes |
| `merge_json` | Deep-merge a value into a JSON file, creating it if missing. Arrays are unioned, scalars overwritten. | yes |
| `add_dependency` | Add packages to `dependencies` or `devDependencies`. Installed once at the end of the run. | yes |
| `add_script` | Add an npm script. Fails softly if a different command already exists under that name. | yes |
| `add_rule` | Append one line to `CLAUDE.md` under the domain's heading. Deduplicated by text. | yes |
| `add_check` | Add `check:<name>` as an npm script, include it in `npm run check:fast` (or, with `slow: true`, only in `npm run check`, which runs `check:fast` and then the slow ones), add it to the CI workflow and, for `precommit` or `both`, to lint-staged. The Stop hook runs `check:fast`. Fails softly (recorded conflict) if the name already exists with a different command; the validator rejects that across the bank, always-on checks included, and rejects a browser, container or `npm audit` command that is not marked slow. | yes |
| `add_env` | Add a variable to `.env.example` with its example value, and to `lib/env.ts` for runtime validation. Secrets get an empty example. | yes |
| `record_note` | Append a paragraph to `DECISIONS.md` under the question. For things that are neither code nor rule, such as "enable branch protection". | yes |
| `add_hook` | Register a Claude Code hook: a script rendered from a template into `.claude/hooks/<script>.sh`, attached to a lifecycle event (`PreToolUse`, `PostToolUse`, `Stop`, `SessionStart`, `UserPromptSubmit`) with a tool matcher (tool events only; `*` otherwise). A blocking hook exits 2 with the reason on stderr. Written to `.claude/settings.json` under `hooks` by the enforcement adapter. | yes |
| `deny_permission` | Add a rule to `permissions.deny` in `.claude/settings.json`, such as `Read(./.env)` or `Bash(git push --force*)`. Claude Code refuses the matching call before any hook runs. `Edit(...)` rules cover every editing tool; `Write(...)` matches nothing. | yes |

## Verifier tiers

- `blocked`: the option adds an `add_hook` with `blocks: true` or a `deny_permission`. The
  agent cannot perform the action. The validator also rejects a blocking hook or denial on an
  option that is not marked blocked, so the label is exact in both directions.
- `gate`: the option adds an `add_check`. A violation fails `npm run check` and CI.
- `advisory`: documented in `CLAUDE.md` only.

An option may carry a hook and a check; it is labelled by the strongest tier it adds.

## Where things land

- Rules: `CLAUDE.md`, grouped by domain, one line each, imperative. `AGENTS.md` points at it.
- Checks: `package.json` scripts `check:*`, aggregated by `check`; `.github/workflows/ci.yml`
  when CI is on; `.lintstagedrc.json` when pre-commit hooks are on.
- Hooks and denials: `.claude/settings.json` (merged, so the engineer's own entries survive),
  scripts in `.claude/hooks/`. See `docs/claude-code.md` for the schema and its source.
- Env: `.env.example` and `lib/env.ts` (zod schema; the app refuses to boot with missing vars).
- Decisions: `DECISIONS.md`, one section per domain, one entry per question; `decisions.json`.

## Always-on sections

A domain file may carry `files`, `hooks`, `denies`, `checks`, `rules`, `env` and `dependencies`
outside any question. They apply on every run. Security uses them for its rules, checks, the
secrets hook, the safe-shell hook and the `.env` denials; the base uses them for the gate
protection hook, the settings and hooks denials, and the revisit skill.

## Templates

`write_file` and `add_hook` refer to templates by key. `templates/MANIFEST.md` lists every key
with its target and a description. The validator fails if a bank references a key that is not in
the manifest. Skills are plain `write_file` actions to `.claude/skills/<name>/SKILL.md`; no
separate action type is needed.

## Why no `run` action

An arbitrary shell step would let an option do anything, which defeats the point. The base
scaffold (`questions/base.yaml`) is the only place commands run, and it is fixed. Hook scripts run
shell, but only inside Claude Code, only on the event they are registered for, and the agent
cannot change them.
