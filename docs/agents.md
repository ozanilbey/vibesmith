# Agents: what each adapter knows, and where it was checked

One bank, one engine, five adapters (`src/adapters/`). Each adapter declares its words (the names the
bank and the templates leave as `{{placeholders}}`), its capability row, how its hooks file looks,
which context file carries the rules, how it is launched, and how it answers headless as the model.
Everything below was checked against the vendors' documentation on 2026-12-09 by reading the cited
pages; nothing was run against the Codex, Grok Build, Gemini CLI or Muse Code binaries, because none
of them is installed here. Items marked **unverified** are the ones a first real run must confirm.
Claude Code has its own page, `docs/claude-code.md`, and was run for real.

## The hook protocol, and the shim

The hook scripts in `templates/hook-*.tpl` speak one protocol: the tool call as JSON on stdin
(`tool_name`, `tool_input` with `file_path`, `content`, `old_string`, `new_string` or `command`,
`cwd`), exit 2 with the reason on stderr to refuse, exit 0 to allow; a Stop hook exits 2 to keep the
turn going. The project root is `cwd` from the payload, else `CLAUDE_PROJECT_DIR` (the variable's
name is historical; Gemini CLI even sets it as a compatibility alias), else the current directory.

Every agent except Claude Code gets the same shim beside its hook scripts, `vibesmith-hook.mjs`
(`templates/hook-shim.tpl`, installed by `src/adapters/shim.ts`). It takes one argument, the script
name, and the agent's payload on stdin; it maps camelCase fields (Grok Build) to snake_case, joins
array commands, splits a Codex `apply_patch` into one Write or Edit call per touched file, sets the
root, runs the script, and passes exit 2 through. With the argument `deny` it enforces the
permission rules in `vibesmith-deny.json` next to it, the canonical `Tool(pattern)` rules the bank
declares (`Read(./.env)`, `Edit(./.codex/hooks/**)`, `Bash(git push --force*)`): a `Read` denial
covers Read, Edit and Write; `**` crosses directories; `*` in a shell rule matches anything. That is
how an agent with no hand-written static denial still gets the `deny_permission` tier before any
tool runs, and why every row below says the agent can deny.

The bank's matchers use the canonical tool names `Edit|Write|Bash`; each adapter appends its own
names (`src/adapters/shim.ts`, `matcherFor`), so a project hooks file reads
`Edit|Write|Bash|apply_patch|shell|exec_command|local_shell` for Codex, for example.

## Capability rows

| Agent | Pre-tool hook | Deny | Stop hook | Headless | Files it needs trusted |
| --- | --- | --- | --- | --- | --- |
| Claude Code | PreToolUse, exit 2 | `permissions.deny`, static | Stop, exit 2 | `claude -p --json-schema` | none |
| Codex | PreToolUse, exit 2 | shim | Stop, exit 2 | `codex exec --json --output-schema` | `.codex/hooks.json` (trusted project; hooks reviewed once) |
| Grok Build | PreToolUse, exit 2 | shim (native rules exist; see below) | Stop, exit 2 | `grok -p --output-format json` | `.grok/hooks/*.json` (`--trust` or `/hooks-trust`) |
| Gemini CLI | BeforeTool, exit 2 | shim | AfterAgent, exit 2 | `gemini -p --output-format json` | `.gemini/settings.json` (trusted folder) |
| Muse Code | PreToolUse, exit 2 | shim | Stop, exit 2 | `muse exec --json --prompt-file` | `.muse/hooks.json` (trusted workspace) |

## Codex (OpenAI)

Words: agent "Codex", command `create-codex-app`, package `@vibesmith/codex`, rules file
`AGENTS.md`, skills `.agents/skills/`, hooks file `.codex/hooks.json`, scripts `.codex/hooks/`.

- Hooks: `.codex/hooks.json` in the Claude Code shape (`hooks.PreToolUse[].matcher`, `hooks[].type
  = "command"`, `timeout` in seconds); events include `PreToolUse`, `PostToolUse`, `Stop`; a hook
  blocks with exit 2 and the reason on stderr; stdin carries `tool_name`, `tool_input`, `cwd`. Project
  hooks run only in a trusted project and are reviewed once (`/hooks`). Source:
  https://learn.chatgpt.com/docs/hooks (the redirect target of developers.openai.com/codex/hooks).
- Tool names: edits arrive as `apply_patch` (one patch, several files; the shim splits it); the shell
  tool has been `shell`, `exec_command` and `local_shell` across versions, and the docs' own matcher
  examples use `Bash`, so the matcher names all of them. **Unverified:** that `apply_patch` is the
  only edit tool a current build exposes, and the exact field (`patch` or `input`) that carries the
  patch text; the shim accepts both.
- Static denial: `.codex/rules/*.rules` (Starlark `prefix_rule(..., decision="forbidden")`) is
  experimental and trusted-project-only, and filesystem denies need a permission profile that would
  override the person's sandbox choice. Not written; the shim enforces the deny rules instead.
  Source: https://learn.chatgpt.com/docs/agent-configuration/rules and
  https://learn.chatgpt.com/docs/config-file/config-reference.md.
- Context: `AGENTS.md` from the Git root down, 32 KiB cap. Source:
  https://learn.chatgpt.com/docs/agent-configuration/agents-md.
- Skills: `.agents/skills/<name>/SKILL.md`; invoked as `$revisit-decision`. Source:
  https://learn.chatgpt.com/docs/build-skills.
- Headless: `codex exec --json --sandbox read-only --ask-for-approval never --skip-git-repo-check
  --ephemeral [--output-schema <file>] -`, prompt on stdin (`-`); the answer is the
  `item.completed` event whose `item.type` is `agent_message` (`item.text`). Source:
  https://learn.chatgpt.com/docs/non-interactive-mode and
  https://github.com/openai/codex/blob/main/codex-rs/exec/src/cli.rs.
- Hand-off: `codex --sandbox read-only "<prompt>"` for the plan-like first session (there is no
  plan flag; `/plan` exists inside), `codex "<prompt>"` with `--build`. Version check:
  `codex --version` prints `codex-cli X.Y.Z`.

## Grok Build (xAI, formerly Cursor)

Words: agent "Grok Build", command `create-grok-app`, package `@vibesmith/grok`, rules file
`AGENTS.md`, skills `.agents/skills/`, hooks file `.grok/hooks/vibesmith.json`, scripts
`.grok/hooks/vibesmith/`.

- The product: Grok Build 2.0 (2026-11-30) unifies the Grok Build terminal interface with Cursor's
  agent harness; the binary is `grok`, the installer also creates `cursor-agent` when the name is
  free, and the legacy `agent` keeps working. Every cursor.com/docs/cli page redirects to
  docs.grok.com/build. Source: https://docs.grok.com/build/whats-new and
  https://grok.com/news/cursor-is-now-grok-build/.
- Hooks: JSON files under `.grok/hooks/` in the Claude Code shape (no `version` key); events include
  `PreToolUse`, `PostToolUse`, `Stop`; exit 2 denies; stdin fields are camelCase (`hookEventName`,
  `toolName`, `toolInput`, `workspaceRoot`), which the shim translates; env `GROK_WORKSPACE_ROOT`,
  which the hook commands use. Project hooks need trust (`--trust`, `/hooks-trust`). It also reads
  `.claude/settings.json` and `.cursor/hooks.json`. Source: https://docs.grok.com/build/features/hooks.
  **Unverified:** the field names inside `toolInput` (the shim accepts `file_path`, `filePath`,
  `path`, `command`, `content`, `old_string`/`oldString`, `new_string`/`newString`).
- Static denial: `[permission] deny = ["Bash(git *)", "Edit(**/*.rs)"]` in a committed
  `.grok/config.toml`, the canonical syntax. Not written yet because the engine merges JSON files
  only and a TOML merge is not built; the shim enforces the deny rules meanwhile. The first thing
  to add when the TOML merge exists. Source: https://docs.grok.com/build/features/permissions.
- Context: reads `AGENTS.md` and `CLAUDE.md` per directory, plus `.grok/rules/*.md`,
  `.cursor/rules/*.mdc`. Source: https://docs.grok.com/build/features/project-rules.
- Skills: `.grok/skills/`, `.agents/skills/` and the Claude and Cursor folders via compat; invoked as
  `/revisit-decision`. Source: https://docs.grok.com/build/features/skills-plugins-marketplaces.
- Headless: `grok -p --output-format json --sandbox read-only --max-turns 1 "<prompt>"`; headless
  mode does not read stdin, so the prompt is the last argument; the answer is the `text` field.
  Source: https://docs.grok.com/build/cli/headless-scripting. **Unverified:** whether the current
  binary spells the streaming format `stream-json` or `streaming-json` (not used here), and the
  exact `-p` form.
- Hand-off: `grok --trust --plan "<prompt>"`, `grok --trust "<prompt>"` with `--build`.

## Gemini CLI (Google)

Words: agent "Gemini CLI", command `create-gemini-app`, package `@vibesmith/gemini`, rules file
`GEMINI.md` (importing `AGENTS.md`), skills `.agents/skills/`, hooks and settings
`.gemini/settings.json`, scripts `.gemini/hooks/`.

- Caveat: geminicli.com pages carry a banner saying Gemini CLI was replaced by Antigravity CLI on
  2026-06-18 for unpaid-tier users; the docs are live and the package still builds. Weigh the
  adapter's future accordingly; an Antigravity adapter would be the same four modules.
- Hooks: `hooks` in `.gemini/settings.json`: `BeforeTool` (pre-tool), `AfterTool`, `AfterAgent`
  (the stop hook); handlers `{ name, type: "command", command, timeout }` with the timeout in
  milliseconds; matchers are regexes over Gemini's tool names (`write_file`, `replace`,
  `run_shell_command`, `read_file`); stdin carries `tool_name`, `tool_input`, `cwd`; exit 2 with
  stderr blocks, and for `AfterAgent` sends the reason back as the next prompt; env
  `GEMINI_PROJECT_DIR` (and `CLAUDE_PROJECT_DIR` as an alias). Project settings load only in a
  trusted folder. Source: https://geminicli.com/docs/hooks/ and
  https://geminicli.com/docs/hooks/reference/.
- Static denial: `tools.exclude` takes shell prefixes (`run_shell_command(git push)`) but nothing
  path-based, and the workspace policy folder is disabled; the shim enforces the deny rules.
  Source: https://geminicli.com/docs/tools/shell/ and https://geminicli.com/docs/reference/policy-engine/.
- Context: `GEMINI.md` by default, with `@./AGENTS.md` imports (max depth 5). Source:
  https://geminicli.com/docs/cli/gemini-md/ and https://geminicli.com/docs/reference/memport/.
- Skills: `.gemini/skills/` or `.agents/skills/`, activated by name. Source:
  https://geminicli.com/docs/cli/skills/.
- Headless: `gemini --output-format json --approval-mode plan -p "<instruction>"` with the prompt
  on stdin (the `-p` text is appended to stdin); the answer is the `response` field; there is no
  schema flag, so the JSON is parsed out of the text. Source: https://geminicli.com/docs/cli/headless/.
  **Unverified:** that plan mode in headless use never leaves read-only tools for a one-turn answer.
- Hand-off: `gemini --approval-mode plan -i "<prompt>"`, `gemini -i "<prompt>"` with `--build`.
  Source: https://geminicli.com/docs/cli/cli-reference/ and https://geminicli.com/docs/cli/plan-mode/.

## Muse Code (Meta)

Words: agent "Muse Code", command `create-muse-app`, package `@vibesmith/muse`, rules file
`AGENTS.md`, skills `.agents/skills/`, hooks file `.muse/hooks.json`, scripts `.muse/hooks/`.

- The product: launched in beta 2026-08-05, out of beta 2026-08-31, changelog at 1.4.28 on
  2026-12-08; installed with Meta's script, binary `muse`. Source: https://dev.meta.ai/docs/muse-code
  and https://dev.meta.ai/docs/muse-code/changelog. The frozen prototype in `~/GitHub/create-muse-app`
  assumed this shape before the docs existed; this adapter is written from the docs, not ported.
- Hooks: `.muse/hooks.json` in the Claude Code shape (`timeout` in seconds, default 600); 17 events
  including `PreToolUse` and `Stop`; exit 2 with stderr blocks; stdin carries `tool_name`,
  `tool_input`, `cwd`, and `stop_hook_active` for Stop. Hooks run with a cleared environment (only
  `HOME`, `PATH` and a few others survive), so the hook commands are relative and the shim takes the
  root from the payload. Project hooks need a trusted workspace. Source:
  https://dev.meta.ai/docs/muse-code/extending#hooks and
  https://meta-models.github.io/muse-code-sdk/1.4/guides/extend/hooks/. **Unverified:** that hooks
  run from the project directory (the relative command depends on it; if not, the next version uses
  an absolute path written at generation time).
- Static denial: permission profiles can carry deny patterns but the hand-written format is not
  documented; the shim enforces the deny rules. Source: https://dev.meta.ai/docs/muse-code/permissions.
- Context: `AGENTS.md`, walking up to the nearest `.git`. Source:
  https://dev.meta.ai/docs/muse-code/configuration.
- Skills: `.agents/skills/<id>/SKILL.md`; invoked as `/revisit-decision`. Source:
  https://meta-models.github.io/muse-code-sdk/1.4/guides/extend/skills/.
- Headless: `muse exec --json --prompt-file <file> --max-model-steps 1 --disable-approval
  --no-session-log`; stdin is not documented, so the prompt goes in a file. The JSONL event shape is
  not documented either, so the adapter takes the last event text that holds a JSON object. Source:
  https://dev.meta.ai/docs/muse-code/extending#headless. **Unverified:** the event shape and
  whether `--max-model-steps 1` is enough for a one-turn answer.
- Hand-off: Muse documents no initial-prompt argument, so the hand-off starts `muse
  --trust-workspace` and the person pastes `BUILD_PROMPT.md`; `/plan` plans first.

## What a first real run of each must confirm

In order of risk: the Muse `--json` event shape; the Codex `apply_patch` field and the shell tool
name; whether Codex and Muse run hooks from the project directory; the Grok Build `toolInput` field
names and `-p` form; Gemini's headless plan mode. Each is a one-line change in the adapter or the
shim, with the matching line in `tests/agents.test.ts` or `tests/shim.test.ts`.
