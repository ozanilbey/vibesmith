# Action types

The CLI implements these eight primitives once. The question bank uses nothing else. Keeping the
set closed is what makes the bank a readable spec: anyone can see exactly what an answer does.

| Type | Effect | Idempotent |
| --- | --- | --- |
| `write_file` | Render a template to a path. Fails softly (recorded conflict) if the path was already written this run. | yes |
| `merge_json` | Deep-merge a value into a JSON file, creating it if missing. Arrays are unioned, scalars overwritten. | yes |
| `add_dependency` | Add packages to `dependencies` or `devDependencies`. Installed once at the end of the run. | yes |
| `add_script` | Add an npm script. Fails softly if a different command already exists under that name. | yes |
| `add_rule` | Append one line to `AGENTS.md` under the domain's heading. Deduplicated by text. | yes |
| `add_check` | Add `check:<name>` as an npm script, include it in `npm run check`, add it to the CI workflow and, for `precommit` or `both`, to lint-staged. | yes |
| `add_env` | Add a variable to `.env.example` with its example value, and to `lib/env.ts` for runtime validation. Secrets get an empty example. | yes |
| `record_note` | Append a paragraph to `DECISIONS.md` under the question. For things that are neither code nor rule, such as "enable branch protection". | yes |
| `add_hook` | Register an agent hook: a script rendered from a template into `.claude/hooks/`, attached to a lifecycle event (`PreToolUse`, `PostToolUse`, `Stop`, `SessionStart`) with a tool matcher. A blocking hook refuses the action with a message. Written to `.claude/hooks.json` by the enforcement adapter; a front end without one skips these and downgrades the option's tier. | yes |

## Verifier tiers

- `blocked`: the option adds an `add_hook` with `blocks: true`. The agent cannot perform the
  action.
- `gate`: the option adds an `add_check`. A violation fails `npm run check` and CI.
- `advisory`: documented in `AGENTS.md` only.

An option may carry both a hook and a check; it is labelled by the strongest tier it adds.

## Where things land

- Rules: `AGENTS.md`, grouped by domain, one line each, imperative.
- Checks: `package.json` scripts `check:*`, aggregated by `check`; `.github/workflows/ci.yml`
  when CI is on; `.lintstagedrc.json` when pre-commit hooks are on.
- Env: `.env.example` and `lib/env.ts` (zod schema; the app refuses to boot with missing vars).
- Decisions: `DECISIONS.md`, one section per domain, one entry per question.

## Templates

`write_file` refers to templates by key. `templates/MANIFEST.md` lists every key with its target
and a description. The templates themselves are authored when the CLI is built; the manifest is
the contract. The validator fails if a bank references a key that is not in the manifest.

## Why no `run` action

An arbitrary shell step would let an option do anything, which defeats the point. The base
scaffold (`questions/base.yaml`) is the only place commands run, and it is fixed.
