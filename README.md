# create-claude-app

Not started. This folder holds research notes gathered while designing and authoring
`create-muse-app` (../create-muse-app) on 2026-11-09, so this project can start from them.

Same idea, different agent: `create-muse-app` targets a model with no agent, so enforcement is
files, rules and checks. `create-claude-app` targets Claude Code, which has hooks, settings,
skills and a `-p` mode, so decisions can become gates the agent cannot pass.

- [research/01-what-transfers.md](research/01-what-transfers.md): what to reuse from create-muse-app as is
- [research/02-what-changes.md](research/02-what-changes.md): the Claude Code enforcement layer and other deltas
- [research/03-lessons.md](research/03-lessons.md): things learned authoring the bank that cost time
- [research/04-shared-core.md](research/04-shared-core.md): proposal for one engine, two front ends
- [research/05-open-questions.md](research/05-open-questions.md)

Earlier material: the claude.ai chat "Building a demo for Claude event in San Francisco"
(2026-09-26) produced a docs ZIP "Create claude app docs" (34 files, 19 decision records, 12
product questions plus 8 security rules). It has not been downloaded here. The create-muse-app
bank supersedes its question catalog; its decision records are still worth reading for the
Claude Code specific reasoning (CLAUDE.md is context not enforcement; PreToolUse hooks block).
https://claude.ai/chat/6330fb5f-ba5a-4bae-9e53-afbf2c206a56

## After the build (2026-11-09, later)

The Muse CLI was built at the event. Read `../create-muse-app/docs/learnings.md` first: it
records what the build confirmed or changed (pure resolver, plan-before-disk, aggregates versus
templates, adapters isolating the unknown, UX escape hatches, template verification patterns)
and a concrete list of what to do differently for Claude Code (three verifier tiers, `claude -p`
transport, CLAUDE.md, plan-mode hand-off, revisit skill, Stop hook, shared engine first).
