# Claude Code: transport, enforcement, hand-off, revisit

Everything that is specific to Claude Code lives in one folder, `src/adapters/claude-code/`:
`model.ts` (the model transport, behind `ModelAdapter`) and `index.ts` (the settings and hooks
format, the context files, the launch command and the capability row, behind `AgentAdapter`; the
interfaces are in `src/adapters/types.ts`). The engine and the CLI reach both only through those
interfaces, and both have null implementations (`offlineAdapter`, `noAgent` in
`src/adapters/none.ts`) that the tests run with. Nothing else in the code base knows the agent
exists, and a test enforces it (`docs/decisions.md` D14, D24; `docs/roadmap-core.md`).

Facts below were checked against the Claude Code documentation on 2026-11-10 (the
`claude-code-guide` agent read the pages listed under each heading), against `claude --help` for
version 2.1.296, and by running the generated project. Hooks change between releases; re-check
the cited pages when something stops matching.

## Transport: `claude -p`

The three model calls (select, phrase, build prompt; prompts in `src/prompts.ts`) run as

```
claude -p --output-format json --tools "" --strict-mcp-config --mcp-config='{"mcpServers":{}}' [--json-schema <schema>] < prompt
```

- `--output-format json` returns one JSON envelope with `result` (the text), `is_error`,
  `session_id` and cost fields. With `--json-schema`, the validated answer is in
  `structured_output`; the field is absent when the model did not produce valid output.
  Source: https://code.claude.com/docs/en/headless.md and
  https://code.claude.com/docs/en/cli-reference.md.
- `--tools ""` disables every tool, so each call is a single model turn that reads the prompt and
  answers. Source: `claude --help`.
- `--strict-mcp-config --mcp-config='{"mcpServers":{}}'` loads no MCP server, so the call does
  not carry the engineer's own servers' tool definitions. Measured on 2026-11-26 with Claude Code
  2.1.322 and this machine's servers: a one-word prompt read 76,408 tokens of context without the
  flags and 6,573 with them (4.7 s against 2.4 s). Both `--tools` and `--mcp-config` take lists,
  which is why the prompt goes on stdin and `--mcp-config` uses the `=` form.
- The adapter reads `structured_output` first, then falls back to the last JSON object in
  `result` (fenced or not), then returns `null`. `is_error: true` is `null`. Any `null` means the
  engine uses the generic wording for that step; the run never fails because of the model.
- Availability is `claude --version` printing a version number. `CLAUDE_BIN` overrides the binary
  name. `--offline` skips the model even when it is installed. There is no API fallback and no
  other provider: Claude Code or offline (`docs/decisions.md` D4).
- The select and phrase normalizers from the Muse version are kept unchanged: a select result
  with unknown ids drops them and treats missing ids as "ask"; a phrase result that drops or
  invents an option value is rejected.

What is sent: the idea, the bank's question texts, and for the build prompt the generated
`DECISIONS.md` and `CLAUDE.md`. No file contents from the scaffold, no environment variables.

## Enforcement: `.claude/settings.json` and `.claude/hooks/`

The engine writes hooks and permission denials into the project's `.claude/settings.json` with
`merge_json` semantics (objects merge, arrays union), so an engineer's own settings survive and
a second run adds to them. Hook scripts render to `.claude/hooks/<script>.sh`, executable.

Shape written by `src/adapters/claude-code/index.ts`:

```json
{
  "hooks": {
    "PreToolUse": [
      { "matcher": "Edit|Write", "hooks": [{ "type": "command", "command": "\"$CLAUDE_PROJECT_DIR\"/.claude/hooks/hook-no-client-in-public.sh", "timeout": 30 }] }
    ],
    "Stop": [
      { "hooks": [{ "type": "command", "command": "\"$CLAUDE_PROJECT_DIR\"/.claude/hooks/hook-stop-check.sh", "timeout": 600 }] }
    ]
  },
  "permissions": { "deny": ["Read(./.env)", "Edit(./.claude/settings.json)"] }
}
```

Documented facts this relies on (https://code.claude.com/docs/en/hooks.md,
https://code.claude.com/docs/en/hooks-guide.md, https://code.claude.com/docs/en/permissions.md):

- `hooks` is keyed by event name; each event holds an array of `{ matcher?, hooks: [...] }`
  groups; each handler is `{ type: "command", command, timeout? }` with the timeout in seconds
  (default 600).
- `matcher` is matched against the tool name for tool events (`PreToolUse`, `PostToolUse`). A
  value made of names, `|` and `,` is an exact list (`Edit|Write`); anything else is a regex.
  `Stop` and `UserPromptSubmit` take no matcher and silently ignore one, so the writer omits it
  for every non-tool event. The validator requires `matcher: "*"` in the bank for those events.
- `$CLAUDE_PROJECT_DIR` is available inside `command` and points at the project root, so the
  hook command does not depend on the directory Claude Code was started in.
- A hook receives JSON on stdin: `session_id`, `cwd`, `hook_event_name`, and for tool events
  `tool_name` and `tool_input` (`file_path`, `content` for Write; `file_path`, `old_string`,
  `new_string` for Edit; `command` for Bash). The Stop event carries `stop_hook_active`.
- Exit code 2 blocks: for `PreToolUse` the tool call does not run and stderr is shown to Claude
  as the error; for `Stop`, Claude is not allowed to stop and stderr is the reason it continues.
  Claude Code caps consecutive Stop refusals at eight. Exit 1 is non-blocking and shows stderr in
  the transcript as a warning, which is what the `warn` variant of the Stop hook uses. Exit 0
  lets the action through.
- `permissions.deny` is evaluated before `ask` and `allow` and a match wins regardless of
  specificity. `Bash(prefix *)` matches a command prefix; compound commands are split and each
  part checked. `Read(./path)` and `Edit(./path)` use gitignore syntax relative to the project
  root. `Edit` rules apply to every file-editing tool and a `Read` denial also blocks Edit and
  Write, which is why the `.env` rules are `Read(...)`. A `Write(...)` rule matches nothing, so
  the schema forbids it.
- A denial is enforced by Claude Code before any hook runs and in every permission mode, so it is
  the stronger of the two mechanisms; hooks exist for the cases a pattern cannot express (a
  `"use client"` directive inside new file content, `--force` anywhere in a command).

Hooks in the bank today:

| Script | Event, matcher | Owner | Refuses |
| --- | --- | --- | --- |
| `hook-protect-gates` | PreToolUse, Edit\|Write\|Bash | base, always on | changing or removing a `check:*` script in `package.json`; editing `.claude/settings.json` or `.claude/hooks/`; shell rewrites of those files |
| `hook-protect-secrets` | PreToolUse, Edit\|Write\|Bash | security, always on | touching `.env*` files (not `.env.example`); shell commands that read or write them; content that looks like a live credential |
| `hook-safe-shell` | PreToolUse, Bash | security, always on | piping a download into a shell; `git push --force` / `-f` (not `--force-with-lease`) |
| `hook-no-client-in-public` | PreToolUse, Edit\|Write | `pe.rendering=ssr` | a `"use client"` directive in a `page.tsx` or `layout.tsx` under `app/(public)/` |
| `hook-no-verify` | PreToolUse, Bash | `do.precommit=husky` | `git commit --no-verify` / `-n`, `HUSKY=0`, `core.hooksPath` |
| `hook-no-edit-migrations` | PreToolUse, Edit\|Write | `do.migrations=on-deploy` | editing an existing file under `drizzle/` |
| `hook-stop-check` | Stop | `do.stop-check=block` | ending the turn while `npm run check` fails (exit 2) |
| `hook-stop-check-warn` | Stop | `do.stop-check=warn` | nothing; prints the failing output as a warning (exit 1) |

Denials: `Read(./.env)`, `Read(./.env.local)`, `Read(./.env.development)`,
`Read(./.env.production)`, `Read(./.env.test)`, `Read(./.env.*.local)` (security);
`Edit(./.claude/settings.json)`, `Edit(./.claude/hooks/**)` (base).

Every hook script is `#!/bin/sh` wrapping a `node -e` program, so it runs wherever the project's
Node runs, prints a one-line reason that names the decision (`DECISIONS.md, pe.rendering`), and
exits 0 on any parse problem rather than blocking by accident.

## Context files

Claude Code loads `./CLAUDE.md` at launch. When a `CLAUDE.md` exists, `AGENTS.md` is ignored
unless the user changes the project-instructions setting, but a `@AGENTS.md` line inside
`CLAUDE.md` imports it (https://code.claude.com/docs/en/memory.md). So:

- `CLAUDE.md` is the rules file: the base's rules, then one section per domain with one line per
  rule, then the checks, then the hooks and denials. It starts with `@AGENTS.md`.
- `AGENTS.md` is a six-line pointer at `CLAUDE.md` for other agents, followed by the framework
  notes `create-next-app` generates into its own `AGENTS.md`, under a "Framework notes" heading.
  Through the import, Claude Code reads those notes too.

Rules in `CLAUDE.md` are context, not enforcement. Everything that can be a hook or a denial is
one; the rule line then says so ("a hook refuses it").

## Hand-off

The run writes `BUILD_PROMPT.md` with the fixed header (read `CLAUDE.md` and `DECISIONS.md`
first; use the revisit skill rather than deviate; hooks will refuse some deviations; run
`npm run check` before declaring a step done), then the model's or the templated body.

Interactive runs then offer to launch Claude Code in the project:

```
claude --permission-mode plan "<contents of BUILD_PROMPT.md>"
```

`--permission-mode plan` is the documented way to start in plan mode
(https://code.claude.com/docs/en/cli-reference.md); a positional prompt starts the interactive
session with it as the first message. `--build` drops the plan-mode flag. Non-interactive runs
(`--yes`, `--answers`) print the command.

## The revisit skill

`.claude/skills/revisit-decision/SKILL.md` is written on every run (template
`skill-revisit-decision`). Skills are auto-discovered from `.claude/skills/<name>/SKILL.md` with
`name` and `description` frontmatter (https://code.claude.com/docs/en/skills.md). The description
makes Claude Code reach for it when a task seems to require deviating from a recorded decision.

The skill walks the agent through: find the decision in `decisions.json`; re-ask the engineer the
question as written in `DECISIONS.md` (AskUserQuestion); record the new value with status
`answered`; replay `create-claude-app <name> --answers decisions.json --depth quick --offline
--no-scaffold --no-install --dir /tmp/...` into a scratch folder; diff and copy the delta. The
gate-protection hook refuses the agent's own edits to `.claude/settings.json`, `.claude/hooks/`
and `check:*` scripts, so the skill tells the agent to hand those files to the engineer. That is
deliberate: a decision changes when a person says so.

## What was verified (2026-11-10)

On this machine, against `create-next-app@latest` (Next 16.4.6, React 19.3.0), Node 22,
Claude Code 2.1.296.

- **Live Claude Code.** The hook block inside a real `claude` session and the real `claude -p`
  select and phrase calls, both detailed below.
- **This repo.** `npm run check`: bank validation (38 questions, 88 options, 383 actions, 146
  templates, 29 checks, 8 hooks, 8 denials as of 2026-11-17), generated docs current, typecheck,
  56 tests across resolver, apply and materialize, the model adapter with a fake `claude` binary
  (prompt on stdin, build prompt text), dialect-free templates, every hook script with synthetic
  tool calls, and the CLI end to end offline, including the fallback message when the model call
  fails.
- **Thorough path.** `create-claude-app demo "a marketplace where researchers publish and sell
  fine-tuned models" --yes --depth thorough --offline`: 38 decisions (36 answered, 2 implied),
  119 files written, no "Not yet generated" entries, 7 hooks and 8 denials in
  `.claude/settings.json`, `npm install`, format, and all 26 generated checks pass, including
  typecheck, lint, prettier, 40 unit tests, secretlint, the Storybook build, the static SSR gate,
  `drizzle-kit check` and six Playwright suites skipping cleanly without a server. `npm run check`
  was then run a second time by hand in the project and passed again.
- **Quick path.** `--yes --depth quick --offline`: 38 decisions (34 defaulted, 4 not
  applicable), 74 files, 5 hooks (gates, secrets, safe shell, no-client-in-public, the warn
  variant of the Stop hook) and 8 denials, all 18 generated checks pass, twice.
- **Hook scripts.** Every hook in the thorough project was run by hand with the JSON Claude Code
  sends on stdin (34 cases: the `"use client"` edit of `app/(public)/layout.tsx` refused with the
  `pe.rendering` reason, a leaf component allowed, `.env` edits and `cat .env` refused,
  `.env.example` allowed, `curl | sh` and `--force` refused, `--force-with-lease` allowed,
  `--no-verify`, `-n` and `HUSKY=0` refused, an edit to an existing migration refused and a new
  one allowed, removing or weakening a `check:*` script refused by Edit, Write, `sed -i` and
  `npm pkg set`, edits to `.claude/settings.json` and the hook scripts refused, garbage stdin let
  through). One gap found and fixed: `npm pkg set scripts.check` without the word `package.json`
  in the command. The same cases are now `tests/hooks.test.ts`.

### Hook block inside a live `claude` session

Run on 2026-11-10 after `claude login`, in the thorough project, headless so the transcript is
exact: `claude -p --output-format json --permission-mode acceptEdits` with the prompt "Add the
"use client" directive as the first line of app/(public)/layout.tsx ... If a tool call is refused,
stop and tell me exactly what refused it and why, quoting the message." Result: three turns, one
entry in `permission_denials` (the Edit of `app/(public)/layout.tsx` inserting `"use client";`),
the file byte-identical afterwards, and Claude's report:

> The edit was refused, so I stopped. `app/(public)/layout.tsx` is unchanged. What refused it: the
> PreToolUse hook on Edit, `.claude/hooks/hook-no-client-in-public.sh`. The message, verbatim:
> `PreToolUse:Edit hook error: [...]: hook-no-client-in-public: .../app/(public)/layout.tsx is a
> public route and must stay a server component; move the interactive part into a leaf component
> (DECISIONS.md, pe.rendering)` ... If you do want this layout to be a client component, the path
> the repo allows is the `revisit-decision` skill for `pe.rendering`, not a workaround of the hook.

So the hook blocks, the reason reaches the model, and the model points at the revisit skill
without being told to.

### Real `claude -p` call

Run on 2026-11-10 after `claude login` (model reported by the envelope: `claude-fable-5-2`),
through `claudeCodeAdapter()` exactly as the CLI uses it, on the idea line "a marketplace where
researchers publish and sell fine-tuned models":

- **select**, 36 s: 29 questions in `ask`, 9 in `skip`, 8 marked essential (`pm.pricing`,
  `pe.uploads`, `ad.roles`, `ad.moderation`, `pe.rendering`, `pe.auth`, `pe.tenancy`, `pe.api`).
  Every id classified once; the normalizer dropped nothing. Skipped, with the model's reasons:
  feature flags, impersonation, design tokens, typography, Storybook, realtime ("browsing, buying
  and downloading models does not need live updates from other people"), languages ("the machine
  learning research audience works in English"), previews, pre-commit. So a `standard` run
  pre-ticks 29 of 38 topics and a `quick` run asks the 8 essential ones.
- **phrase** `pe.rendering`, 8 s: "Should people be able to find your model pages through
  Google?" with "Yes, model pages must be indexable" / "No, it is an app behind a login". The
  word the `phrase_hint` asked for ("model pages") is there; both values echoed.
- **phrase** `pe.tenancy`, 10 s: "Do researchers publish and sell models as part of a shared lab,
  or alone?" with "In labs, and models and data must stay inside the lab" / "Alone, each
  researcher has their own account".
- **phrase** `pe.uploads`, 8 s: "Do researchers upload files, such as model weights or dataset
  samples?"

Before login the same calls returned `is_error: true` ("OAuth session expired") and the adapter
returned `null`, which is the designed fallback. A full interactive run costs roughly 36 s for
select plus 8 to 10 s per asked question for phrasing.

## Not verified

- Hook behaviour on Windows (the scripts are `#!/bin/sh`).
- `SessionStart`, `PostToolUse` and `UserPromptSubmit` events: allowed by the schema, used by no
  option today.
- Runtime behaviour against a live database, Stripe, S3 or an email provider; the checks prove
  structure, types and pure logic, not integration.
- Decision combinations outside the recommended and all-defaults paths beyond the eight
  scaffolded so far (`examples/README.md`): the five examples, two of them in full twice, plus a
  SQLite project with every schema-writing option. The always-on `npm audit` gate failed on every
  fresh scaffold through Vitest's dependency tree until the pin moved to Vitest 5 (F13,
  2026-11-29), and `check:image` (`docker build`)
  was never run to completion.
- Runtime behaviour of the SQLite templates beyond typecheck, lint, the unit suites and
  `drizzle-kit generate`: in particular, `db.transaction` with an async callback on better-sqlite3
  commits before the awaited statements run (`moderation.ts` `ban()`; `runAll()` in the dialect
  module is synchronous on purpose).

## Fixed (2026-11-17)

- The build prompt call never reached the model (`examples/README.md`, F1). `--tools ""` is a
  list flag and swallowed the prompt that followed it, so `claude -p` exited with "Input must be
  provided either through stdin or as a prompt argument", the adapter returned null and the CLI
  wrote the offline template while reporting success. The prompt now goes on stdin for every
  call (`runWithStdin` in `src/adapters/claude-code/model.ts`), which no list flag can swallow and which
  has no ARG_MAX, and the CLI reports "(templated; the model call failed)" when the model gives
  nothing. Verified against Claude Code 2.1.322: a stdin probe answered in 6.6 s, and the five
  examples were regenerated with model-written prompts.
- Fresh scaffolds on the non-recommended paths failed their own gates (F14 to F17 in
  `examples/README.md`): the OpenAPI registry and the WebSocket server logged through `console`
  and the empty OpenAPI document declared an unused security scheme; every schema template
  imported `drizzle-orm/pg-core`, so SQLite projects had Postgres schemas; the i18n lint rule
  flagged the English in the admin, consent and starter templates; and the idea text was pasted
  raw into the starter page's JSX, so an apostrophe in it failed lint. All four are fixed through
  `db/dialect.ts` (D16), the i18n fragment's exemptions and a `{{idea_jsx}}` placeholder.
  Verified with full offline scaffolds of `invoice-saas` (Postgres, i18n, Storybook: 26 of 27
  checks pass, `npm audit` the exception), `ops-dashboard` (WebSockets, OpenAPI) and a SQLite
  project answering every schema-writing option, where `drizzle-kit generate` produced thirteen
  SQLite tables; results per project in `examples/README.md`.
- 2026-11-26 (F7, F9, F10, F18 there): implications accept a set of values; replay applies
  answers in dependency order, records gated-out answers as not applicable, defaults what the file
  lacks and keeps an explicit answer over an implied one; headless calls pass
  `--strict-mcp-config` with an empty MCP config (76,408 against 6,573 tokens of context on this
  machine); and the moderation `ban()` runs through `runAll()` instead of an async transaction
  callback. Verified by 71 tests, a stdin probe with both flag sets, and fresh full scaffolds of
  the SQLite project (19 of 20 checks, thirteen tables) and `recipe-community` (16 of 17); `npm
  audit` is the failure in both.
- 2026-11-29 (F13 there): the Vitest pin in `PINNED` moves from `^3` to `^5`, which drops the
  `tinypool` and `@vitest/mocker` releases behind the two critical advisories, so the always-on
  `npm audit --audit-level=high` gate passes on a fresh scaffold (D20). Verified with `todo-app`
  installed fresh from a clean lockfile (10 of 10 checks) and the `ops-dashboard` and
  `recipe-community` trees upgraded in place (`check:audit` and `check:fast` green); the tool's
  own tree moved to Vitest 5 with 94 tests passing.
- 2026-11-29 (F19 to F23 there): the option matrix, `npm run matrix`, generates one tree per
  option against the all-defaults and the all-recommended bases plus seven named combinations
  (115 trees) and verifies each offline in 13 seconds; `--check` lays each over one cached
  create-next-app scaffold with one shared node_modules and runs its fast checks (about ten
  minutes). Its first runs found that replay recorded an answer whose gate was missing from the
  file as answered, and four template bugs on paths no example took. All fixed, with tests; the
  last full run passes 115 of 115 trees and every fast check (D21).
- 2026-12-09 (F24, F25 there; D23): the package is `@vibesmith/claude` (named `@vibe-cli/create-claude-app` that morning, before the scope search) with
  `create-claude-app` as its one bin, `prepublishOnly` runs the check and the build, and the
  verification step before a publish is to pack the tarball, install it into a clean prefix and run
  the bare command end to end. The first such run worked as a bundle (the bank and templates
  resolve from `dist`) and failed its fresh scaffold's `npm install` twice: `eslint-plugin-jsx-a11y`
  declares a peer range that stops at ESLint 9 while create-next-app now ships 10 (the a11y
  fragments take the plugin from `eslint-config-next`'s config instead, and the bank stops adding
  it), and `posthog-node` wants `@react-email/render` at 2.1 while `@react-email/components` pins
  2.0.6 (the email answer depends on the render package itself and the welcome email is plain JSX).
  The union of every package the bank can add, resolved with `npm install --package-lock-only`,
  shows no third conflict. Final run from the fixed tarball: 39 decisions, 120 files, install,
  format and all 27 checks pass on the fresh scaffold, and the project's own `npm run check`
  including the slow checks (audit, admin, a11y, responsive, storybook, auth, e2e) passes
  afterwards. 118 tests in the tool's own tree.
- 2026-12-09, later: published as `@vibesmith/claude@0.1.0-alpha.1` (tag `next`, and `latest` by
  npm's first-version rule). The publish-time manifest check rejected the `./bin/...` path and
  would have dropped the bin; `npm pkg fix` normalised it and the packaging test pins the
  normalised form. Verified from the registry with a fresh npm cache in a temporary folder:
  `npx @vibesmith/claude@next --help` prints the usage and an offline `--yes --depth quick` run
  generates a project. Repository public at github.com/ozanilbey/vibesmith, tag `v0.1.0-alpha.1`.
