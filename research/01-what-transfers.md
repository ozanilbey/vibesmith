# What transfers from create-muse-app unchanged

Read these in ../create-muse-app first; they are the spec and need no rewrite for Claude Code.

- **The principle.** The model asks, rules decide. Claude picks and phrases questions and
  writes the build prompt; a deterministic engine owns every consequence. Identical here.
- **The six domains and the gate rule.** Product engineering, devops, product management,
  administration, design, always-on security. Each gated domain opens with "handle X now?";
  no skips the domain but still applies safe-minimum defaults recorded as `defaulted, not
  asked`. `docs/design.md`, `docs/defaults.md`.
- **The bank itself.** `questions/*.yaml`, 37 questions, 86 options, 362 actions. Every
  question, option, consequence and action is agent-agnostic by construction. Copy or, better,
  share (see 04-shared-core.md).
- **The schema and validator.** `schema/domain.schema.json`, `scripts/validate.mjs`. The rule
  "an option marked `gate` must add a check" found 11 dishonest labels on the first run. Keep it.
  Extend the action union with the Claude Code types from 02-what-changes.md.
- **The eight action types.** `docs/action-types.md`. Add to them, do not replace.
- **The config-fragment pattern.** The base rewrites `next.config.ts` and `eslint.config.mjs`
  to import `config/next.json`, `config/eslint-rules.json`, `config/eslint/*.mjs` so options can
  `merge_json` deterministically. Claude Code's own `settings.json` is already JSON, so hooks and
  permissions merge the same way with no trick.
- **Generated docs.** `templates/MANIFEST.md`, `docs/defaults.md`, `docs/bank.md` built by
  `scripts/build-docs.mjs` and checked for staleness by `npm run check`. Reuse the script.
- **The run flow.** `docs/flow.md` steps 1 to 12. Only the model step (2 and 3), the aggregates
  step (8) and the hand-off (12) change.
- **The demo structure.** `docs/demo.md`: ask, skip a domain, show the seam, break a rule,
  hand off. For Claude Code the "break a rule" beat gets stronger: the agent is blocked live by
  a hook instead of a check failing afterwards.
- **Stack.** Next.js + TypeScript and the provisional library picks (`docs/decisions.md` D6).
