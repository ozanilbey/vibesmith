# What changes for Claude Code

Claude Code is an agent with hooks, settings, skills, plan mode and a non-interactive `-p` mode.
Each gives an enforcement or integration point that create-muse-app does not have.

## 1. An enforcement layer: three tiers instead of two

create-muse-app has `verifier: gate` (a check fails afterwards) and `advisory` (documented only).
Claude Code adds a stronger tier: **blocked**, where the agent cannot perform the action at all.

| Tier | Mechanism | Example |
| --- | --- | --- |
| blocked | `PreToolUse` hook exits 2 with a message; `settings.json` `permissions.deny` | editing `.env`; adding `"use client"` under `app/(public)`; `git push --force`; `--no-verify` |
| gate | a `check:*` script, run by CI and by a `Stop` hook | tenancy isolation test; SSR no-JS render |
| advisory | a line in `CLAUDE.md` | "prefer server actions" |

Proposed new action types for the union in `schema/domain.schema.json`:

```yaml
- type: add_hook
  event: PreToolUse            # PreToolUse | PostToolUse | Stop | UserPromptSubmit | SessionStart
  matcher: Edit|Write|MultiEdit
  script: hooks/no-client-in-public.sh   # template key, rendered into .claude/hooks/
  blocks: true                 # exit 2 on violation

- type: deny_permission
  pattern: Bash(git push --force*)

- type: add_skill
  name: revisit-decision       # template key for .claude/skills/<name>/SKILL.md
```

Which of today's bank options would move up a tier (from the 11 the validator flagged plus
others):

- `pe.rendering=ssr`: add a PreToolUse hook that rejects an Edit/Write introducing `"use client"`
  into `app/(public)/**`. The post-hoc `check:ssr` stays.
- `do.precommit=husky`: a PreToolUse hook rejecting `Bash(git commit --no-verify*)` makes
  "advisory, bypassable" into "blocked" for the agent.
- `do.migrations=on-deploy`: a PreToolUse hook rejecting edits to files under `drizzle/` that
  already exist (applied migrations) turns the unenforceable rule into a block.
- security always-on: deny edits to `.env*`, deny `Bash(curl * | sh)`, deny `rm -rf` outside
  the project. These are the obvious wins and need no question.
- base rule "stop and ask before deviating from a recorded decision": a `UserPromptSubmit` or
  `SessionStart` hook injects `DECISIONS.md` into context on every session so it cannot be
  forgotten; a `Stop` hook runs `npm run check` and refuses to end the turn while it fails.

Facts to re-verify against current Claude Code docs before building: hook event names and the
exit-2 contract; whether `Stop` hooks can block; the `permissions.deny` pattern syntax;
`CLAUDE.md` versus `AGENTS.md` precedence. The 2026-09-26 research found all of these in the
docs then, but hooks change between releases.

## 2. Context files

Write `CLAUDE.md` (Claude Code reads it) and also `AGENTS.md` (other agents) or make one a
pointer to the other. Keep both short. The research found Spec Kit's weakness was long,
repetitive markdown that agents still ignored; CLAUDE.md is context, not enforcement, so put
rules there only for the advisory tier and lean on hooks for the rest.

## 3. The model step needs no API key

create-muse-app calls a chat completions API with a key in `.env`. create-claude-app can run
`claude -p --output-format json` (with a JSON schema for structured output) and reuse the
engineer's existing Claude Code login. The three calls (select, phrase, build_prompt) stay the
same; only the transport differs. Keep the offline mode anyway: it still proves the split.

If a model guard is wanted here for symmetry (Claude models only), it is less interesting than
for Muse; drop it unless the audience cares.

## 4. Hand-off

create-muse-app prints a command for "the agent of your choice". create-claude-app can launch
`claude` directly with `BUILD_PROMPT.md`, in plan mode or not. The earlier docs left this open
(plan mode first vs build immediately). Recommendation: start in plan mode by default with a
`--build` flag to skip it; the audience for this tool is cautious engineers.

## 5. A revisit skill

`.claude/skills/revisit-decision/SKILL.md`: when the agent wants to deviate from DECISIONS.md,
the skill walks it through re-asking that one question (reusing the bank) and applying the delta,
instead of silently diverging. This is the Claude Code version of `create-muse-app revisit`.

## 6. Name

"create-claude-app" uses Anthropic's trademark in a package name. The earlier research flagged
that publishing may need approval; it blocks publishing only, not building.
