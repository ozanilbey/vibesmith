# Open questions for create-claude-app

Carried from the 2026-09-26 docs and from today's work.

- **Hook contract.** Re-verify current Claude Code hook events, the exit-code semantics, whether
  `Stop` can block, and `permissions.deny` syntax before writing `add_hook` templates.
- **Stop hook default.** Block the turn while `npm run check` fails, or only warn? Earlier docs
  left it open. Leaning block, with a flag to relax, for the cautious-engineer audience.
- **Plan mode on hand-off.** Default to plan mode with `--build` to skip (recommended), or build
  immediately.
- **CLAUDE.md and AGENTS.md.** Write both, or one with a pointer. Check current precedence.
- **Model guard.** Claude-only guard for symmetry with Muse, or none.
- **Package name.** Trademark question; blocks publishing only.
- **Shared engine first, or fork.** See 04-shared-core.md; recommendation is engine first once
  the Muse CLI exists.
- **Machine-readable decisions.** `decisions.json` beside `DECISIONS.md` so the revisit skill and
  hooks can read answers without parsing markdown. Leaning yes.
- **Which options move to `blocked`.** Start from the list in 02-what-changes.md section 1 and
  the 11 validator findings in 03-lessons.md item 1.
