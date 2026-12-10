# Roadmap: one core, many agents

Written 2026-11-10, before the Claude version was finished. This is the plan for what comes after
it: extracting the agent-agnostic core, adding Muse and Codex adapters, and shipping
`create-vibe-app` as the router in front of all of them.

## The decision this records

On 2026-11-10 Ozan chose to build `create-claude-app` first as a standalone tool, use it, learn
from it and optimize it, and only then extract the shared core. The alternative, extracting the
core first, was rejected for now because a core designed before any version has been used on real
projects would be designed from guesses. The cost accepted: one refactor later, roughly a day,
to move agent-specific code behind interfaces that this document names in advance so the
standalone version drifts toward them rather than away.

The end state is one repository and one codebase:

```
core/           resolver, plan, aggregates, materialize, bank, templates, validator   (agent-agnostic)
adapters/
  claude-code/  model transport, enforcement writer, context file, hand-off
  muse-code/    same four, ported from the frozen event repo
  codex/        same four, written after research
bins/
  create-vibe-app     the router: --agent claude|codex|muse, or auto-detect
  create-claude-app   alias: create-vibe-app --agent claude
  create-codex-app    alias
  create-muse-app     alias
```

`~/GitHub/create-muse-app` stays frozen as the event demo and is never the core. Its two
agent-specific files are ported, not shared.

## What an adapter is

Everything that differs per agent fits four modules. Everything else is core and must not know
which agent is in use.

| Module | Claude Code | Muse Code (frozen repo) | Codex (to verify) |
| --- | --- | --- | --- |
| Model transport | `claude -p --output-format json` | `muse exec` JSONL | `codex exec`? |
| Enforcement writer | `.claude/settings.json` hooks + `permissions.deny` | `.muse/hooks.json` | hooks support unknown |
| Context file | `CLAUDE.md` primary, `AGENTS.md` pointer | `AGENTS.md` | `AGENTS.md` native |
| Hand-off | launch `claude` in plan mode | launch `muse` | launch `codex` |

Plus one declaration per adapter, the **capability row**: can it block a tool call before it
runs, can it deny a permission statically, does it run a Stop-style hook, can it be called
headless with structured output. The core reads the row and degrades the bank honestly: a
`blocked` option on an agent that cannot block becomes `gate` plus a rule, and the generated
`DECISIONS.md` says so in words. That degradation rule is decided once, in core, before the
second adapter exists.

## Phase 0: use the Claude version (now until it has been used on three real projects)

Finish `create-claude-app` standalone. Then use it, and write down what was learned in
`docs/learnings.md` of this repo. Questions to answer with evidence, not opinion:

- Which questions get skipped, and which get answered with the default every time. Candidates to
  demote to always-defaulted or to drop.
- Which generated checks fail on real scaffolds over time as libraries move. Candidates for the
  `PINNED` list or for a periodic template run.
- Whether the blocking hooks fire in practice and whether their reasons are read. If an agent
  routinely hits a hook, the rule belongs earlier, as a question.
- How long a run takes and where people abandon it. Depth defaults may need to move.
- Whether `claude -p` phrasing is worth its latency, measured against the offline wording.
- What the hand-off produces: does the agent read `CLAUDE.md` and `DECISIONS.md` first, does it
  stop before deviating, does the revisit skill get used.

The refactor in phase 1 waits for these answers. Nothing in phase 1 depends on an answer, but the
shape of the bank and the depth presets do.

## Phase 1: extract the core, inside this repo

**Done 2026-12-09** (`docs/decisions.md` D24), the day the alpha was published, before any real
project had run it; Ozan chose to start it while he tries the alpha. What differs from the plan
below: the degradation rule is in `buildPlan` (`src/apply.ts`), not the resolver, because the
resolver knows decisions and not hooks; the interfaces live in `src/adapters/types.ts` with the
null adapters in `src/adapters/none.ts` and the registry in `src/adapters/index.ts`; the model
prompts moved to `src/prompts.ts`. The standalone version had drifted toward the interfaces as
hoped, so steps 1, 2 and 4 were a file move. The one leak found: `questions/base.yaml` names
`.claude/` paths in the revisit skill, two denies and one rule; that moves behind the adapter in
phase 2. Step 5 happened in advance (the repository is `vibesmith`, D23).

No new repository. Move code, don't rewrite it.

1. Name the interfaces in `src/adapters/types.ts`: `ModelAdapter` (exists: select, phrase,
   buildPrompt), `EnforcementAdapter` (render hooks file and scripts from the plan's hooks and
   denies), `ContextWriter` (which files, how rules are rendered, how the scaffold's own agent
   file is merged), `HandOff` (command, flags, plan-mode equivalent), `Capabilities` (the row
   above). The standalone version should already be written so these fall out; if it isn't,
   that is the first learning.
2. Move `src/model/claude-code.ts`, `src/enforce/claude-code.ts`, the `CLAUDE.md` rendering and
   the hand-off into `src/adapters/claude-code/`. The core must compile with a null adapter and
   the engine tests must run against it.
3. Add the degradation rule to the resolver's finalize step, driven by `Capabilities`, with tests
   for an agent that cannot block and one that can.
4. Add `--agent` to the CLI with `claude` as the only valid value. The bin stays
   `create-claude-app`. Nothing user-visible changes in this phase; that is how you know the
   refactor is done.
5. Rename the repository to the generic name once the name is chosen (see phase 4). Git keeps
   history; GitHub redirects the old name.

## Phases 2 and 3: the Codex, Grok Build, Gemini CLI and Muse Code adapters

**Done 2026-12-09** (`docs/decisions.md` D25, `docs/agents.md`), the same day as phase 1, from the
vendors' documentation rather than from installed binaries (none of the four is installed here):
Ozan asked for every provider while he was away. What differs from the plan below: Muse Code was
written from Meta's docs, not ported from the frozen prototype, because the docs now exist; Grok
Build (Cursor's successor) and Gemini CLI were added in the same pass; every agent turned out to run
Claude-shaped hooks and to read `AGENTS.md`, so the four modules per agent are small and one shim
(`templates/hook-shim.tpl`) carries the differences; the degradation rule was not needed, because
the shim gives every agent the `deny_permission` tier before any tool runs. The bank itself stopped
naming Claude's files in the same pass (words, `docs/schema.md`). Each adapter lists what a first
real run must confirm. The original plan for the two adapters follows.

### Phase 2 as planned: Muse adapter

Port `src/model/muse-code.ts` and `src/enforce/muse.ts` from `~/GitHub/create-muse-app` into
`src/adapters/muse-code/`, plus its `AGENTS.md`-primary context writer and `muse` hand-off.
Before merging, do what the event never allowed: install Muse Code and verify the `muse exec`
flags, the JSONL shape and the `.muse/hooks.json` schema against Meta's docs, then replace the
assumptions in both files. Fill its capability row from what was verified. Add `muse` to
`--agent`, and the `create-muse-app` alias bin. The frozen event repo gets a one-line README note
pointing here.

### Phase 3 as planned: Codex adapter

Research first, in `research/codex.md`: how Codex CLI runs headless, whether it emits structured
output, whether it has pre-tool hooks or a permission deny list, how it reads `AGENTS.md`, what
its equivalent of plan mode is. Write the capability row from the docs, not memory. If Codex
cannot block, the degradation rule from phase 1 is what makes the Codex version honest: the same
bank, fewer `blocked` tiers, and the generated project says which rules are advisory there.
Then the four modules, the `codex` value for `--agent`, the alias bin.

## Phase 4: create-vibe-app, the router

- `--agent claude|codex|grok|gemini|muse` exists (D25), with `--<agent>` sugar and one bin file per
  agent under `bin/`. Still to build: auto-detect without the flag (detect which agent binaries are
  installed; one found means use it and say so; several means ask; none means offline with a
  generic `AGENTS.md` and no hooks, which is what the null adapter already produces), and the
  package split below.
- The alias packages are one `package.json` and one bin each. They exist because `npx` runs a
  package's bin only when it has exactly one, and for discoverability (`npx @vibesmith/claude`,
  the bare command `create-claude-app`), and nothing else.
- Naming, decided 2026-12-09 (`docs/decisions.md` D23, `docs/naming.md`): the project is
  `vibesmith` and so is the npm scope. `@vibesmith/cli` holds all the code and every bin
  (`vibesmith`, `create-vibe-app`, `create-<agent>-app`); `@vibesmith/auto` and
  `@vibesmith/<agent>` are one-bin aliases of it. Grok Build joins Codex and Muse as a target. Claude, Codex and
  Muse are three trademarks held by three companies, and the bare names are taken on npm anyway
  (`create-claude-app` and `create-vibe-app` both, by placeholders), so nothing is squatted and
  the scope is the one name that can be promoted.
- The bank is one bank. Agent-specific questions (the Stop hook, the revisit skill) are gated by
  capability, not by agent name, so a future agent with hooks gets them for free.

## What stays constant across all phases

- The model asks, rules decide. No adapter lets the model choose a file, a library or a rule.
- Offline is a first-class, tested path for every agent, and the proof of the split.
- Nine (ten with `deny_permission`) closed action types. New agents add capabilities, not actions.
- The validator rule: blocked needs a block, gate needs a check. Degradation is done by the
  engine and recorded, never by hand-editing the bank per agent.
- Verification is on a real scaffold, both demo paths, every adapter, before anything is called
  done.

## Open questions, to settle when they block

- Whether the aliases are separate npm packages (own README, own `npx` name) or bin entries of the
  one package. Separate packages are better for discovery and worse for release.
- Whether templates need per-agent variants at all. The current guess is no: templates are
  project code, and only hook scripts differ, which the enforcement adapter owns.
- Where learnings live once there are three adapters: one `docs/learnings.md` with a section per
  agent, or one per adapter folder. Decide at phase 2.
