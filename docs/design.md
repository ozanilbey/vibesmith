# Design

`create-claude-app` is a scaffolding CLI for engineers who distrust vibe-coding. It asks the
decisions that agents otherwise make implicitly mid-build, phrased as product questions, and
turns every answer into code, rules, checks and Claude Code hooks before the first line of
application code is written.

Date: 2026-11-10. Status: built; both demo paths verified on a real Next.js 16 scaffold
(`docs/claude-code.md`, "What was verified").

## Why it exists

The wall has moved. create-react-app (2016) let people who had learned React start an application
without first mastering its build; one command stood in for Webpack, Babel and the rest. Coding
assistants have made the build a solved problem and exposed the next one: people now ship whole
products without knowing how to build a product. A prompt never mentions search indexing,
languages, pricing, administration or what happens to a user's data, so the assistant decides each
of those silently, mid-build, and the decisions surface later as rewrites. This tool asks them
first. Each question is skippable, and a skipped question takes a safe default that is recorded as
skipped, so every decision is made on purpose or visibly deferred, never made by accident. It is
the first package of vibesmith, which will do the same for other coding agents
(`docs/roadmap-core.md`, `docs/naming.md`). The framing is Ozan's (2026-12-09); the text is not
his words.

## The one idea

**The model asks, rules decide, hooks enforce.**

Claude picks which questions apply to the project and phrases them in the project's own words.
A deterministic engine turns each answer into files, dependencies, scripts, rules, checks, hooks
and permission denials. The model never chooses a library, a file or a rule. Everything it does
is cosmetic to the outcome, which is why the CLI also runs without it (offline mode, generic
phrasing).

The design is inherited from `create-muse-app`, built the day before at the Muse build event.
What is new here is the enforcement layer: Claude Code is an agent with hooks and permissions, so
a decision can become something the agent is refused at the moment it tries, not something a check
reports afterwards. Everything Claude-specific sits behind two interfaces (`ModelAdapter`,
`AgentAdapter`) with null implementations, so the engine stays agent-agnostic and the planned
extraction into a shared core (`docs/roadmap-core.md`) is a file move.

## Why this shape

Vibe-coding fails because the agent decides big things implicitly: client-side rendering when
SEO mattered, no tenancy boundary when customers must be isolated, pricing enforced only in the
UI. The engineer discovers it days later. Spec-driven tools answer this with long markdown that
agents still ignore. This tool answers with short rules, checks that fail loudly, and hooks that
refuse the action, all set up before the build prompt is handed over.

## Domains

Six domains. Five are asked; one is always on.

| Order | Domain | File | Multiselect over topics |
| --- | --- | --- | --- |
| 1 | Security | `questions/00-security.yaml` | none, always applied |
| 2 | Product management | `questions/10-product-management.yaml` | audience, pricing, trial, signup, analytics, feature flags, privacy, email |
| 3 | Administration | `questions/20-administration.yaml` | roles, audit log, admin pages, impersonation, exports, moderation, deletion |
| 4 | Design | `questions/30-design.yaml` | component kit, theming, tokens, typography, accessibility, responsive, storybook |
| 5 | Product engineering | `questions/40-product-engineering.yaml` | SEO, sign-in, teams, database, uploads, realtime, languages, public API |
| 6 | DevOps | `questions/50-devops.yaml` | CI, hosting, previews, migrations, observability, pre-commit, stop check, testing, dependency updates |

The run opens with the idea, one line. Every asked domain then opens with a multiselect of its
topics, pre-ticked by what the model thinks applies to the idea. Unticked topics take their safe
minimum. Skipping all is one keypress.

The order is by dependency. Business and admin answers imply architecture (seat pricing implies
teams; invite-only signup implies accounts), and architecture answers imply operations
(WebSockets imply a container). Asking engineering after product means engineering is shorter.
Where a later question's `requires` points at an unanswered one, the engine pulls it forward.

## Skipped domains still decide

However many questions the engineer answers, the tool decides everything. A skipped question
takes its `default`, which is the safe minimum, not necessarily the recommended answer. Safe
minimum means the cheapest choice that is painless to upgrade later and painful to retrofit if
absent. Skipping administration still adds a role column and an audit log table. Skipping devops
still adds a lint-and-typecheck CI workflow and a Stop hook that warns when the fast checks fail.

Defaulted decisions are recorded in `DECISIONS.md` as `defaulted, not asked`, so they are
visible and revisitable. See `docs/defaults.md`.

## What a run produces

1. A Next.js + TypeScript app from `create-next-app` (fixed base, see `questions/base.yaml`).
2. `DECISIONS.md`: every question, the answer, whether it was asked or defaulted, the reason,
   and the consequence. `decisions.json` holds the same data for replay and for the revisit skill.
3. `CLAUDE.md`: the rules file Claude Code loads on every session. Short, imperative, one line
   per rule, grouped by domain, with the checks, hooks and denials listed. `AGENTS.md` is a
   pointer to it for other agents, with create-next-app's own framework notes kept below.
4. Checks wired as npm scripts under `check:*`, with `npm run check:fast` running the ones that
   need no browser, container runtime or network, `npm run check` running those and then the slow
   ones, and a GitHub Actions workflow that runs `npm run check` when devops asks for CI. The
   Stop hook runs `check:fast`.
5. `.claude/settings.json` with hooks and permission denials, `.claude/hooks/*.sh` scripts, and
   the `.claude/skills/revisit-decision` skill. See `docs/claude-code.md`.
6. `BUILD_PROMPT.md`: the MVP build prompt, written by Claude from `DECISIONS.md` and the
   engineer's one-line idea. Offline mode writes a templated version. The run offers to launch
   `claude` in the project with it, in plan mode.

## Verifiers

Every option declares how it is enforced, from strongest to weakest:

- `blocked`: a PreToolUse hook exits 2 with the reason, or a `permissions.deny` rule removes
  the action. The agent cannot perform it.
- `gate`: a check exists that fails when the decision is violated.
- `advisory`: we can only document it in `CLAUDE.md`. The label is honest; it is not hidden.

The pitch depends on this honesty. The validator enforces each tier's required action
(`docs/action-types.md`). A rule without a check is a request, not a guarantee; a check without
a hook is a guarantee the agent finds out about afterwards.

## Where the model is used

Three calls, all optional, all through the engineer's own Claude Code login (`docs/claude-code.md`):

1. **Select**: given the idea and the bank, return the question ids that apply, with a one-line
   reason each and up to eight marked essential. The result only pre-ticks the multiselects.
2. **Phrase**: rewrite one selected prompt and its options in the project's vocabulary, guided by
   the question's `phrase_hint`. Values, actions and defaults are untouched.
3. **Build prompt**: write `BUILD_PROMPT.md` from `DECISIONS.md`, `CLAUDE.md` and the idea.

Structured output is requested as JSON matching a schema. If the response does not validate,
the engine falls back to the generic phrasing. The model cannot make the run fail.

## Stack (fixed for this version)

Next.js (App Router) + TypeScript, Tailwind, Drizzle + Postgres, Better Auth, Stripe, Vitest,
Playwright, GitHub Actions, shadcn/ui, next-themes, next-intl. Library picks are provisional and
listed in `docs/decisions.md`.

## Non-goals for this version

- No stack choice. Next.js only.
- No other agent and no API fallback. Claude Code or offline.
- No plugin system for third-party domains.
- No question editing UI. The YAML is the UI.
