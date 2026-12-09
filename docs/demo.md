# Demo script

Time: 90 seconds of running software, then the argument. The point is not the scaffold; everyone
has a scaffolder. The point is that the model asks, rules decide and hooks enforce, and that you
can see the seam.

## Setup before the room

- Claude Code installed and signed in (`claude --version`, and a `claude -p "hi"` that answers).
  Without it the run is offline: generic wording, same decisions, same checks, same hooks.
- A full run takes about three minutes (create-next-app, npm install, 29 checks). Either run it
  live while talking, or pre-generate a project before the room and show the questions live
  with `--dry-run`, which stops after the review screen and writes nothing.
- Idea line: `a marketplace where researchers publish and sell fine-tuned models`.
- Verified on 2026-11-10: the recommended-answers run and the all-defaults run both pass every
  generated check on a fresh scaffold; see `docs/claude-code.md`.

## Beats

1. **Run it.** `npx @vibe-cli/create-claude-app modelmarket "a marketplace where researchers publish and
   sell fine-tuned models"`. Pick *Standard*. The first multiselect appears: *Which business and
   pricing decisions do you want to handle now?* with pricing, trial, signup and privacy
   pre-ticked and analytics, feature flags and email unticked, each with Claude's one-line reason.
   Say: "It read the idea. I have not answered anything yet." Accept the selection.
2. **Seat pricing.** Pick per-seat. Point out the line that appears: *teams: implied by pricing*.
   A business answer just made an architecture decision, and it is recorded as such.
3. **Skip a domain.** At the administration multiselect, untick everything and press enter.
   Say: "I did not answer. It still decided." Open `DECISIONS.md` afterwards and show
   `ad.audit: log, defaulted, not asked`, and that the audit table and helper exist anyway, with
   a test. That is the "however many questions you answer, it decides" rule.
4. **The question that proves the idea.** In engineering, `teams` is already answered. Claude
   has rephrased `pe.rendering` as *Should people be able to find model pages through Google?*
   Point at the words "model pages": the model knew the entity. Pick the recommended answer. Read
   the consequence line aloud: a hook refuses any edit that adds `"use client"` to a public route.
   Choose *Accept recommended for everything else*.
5. **Show the seam.** Open `CLAUDE.md`: one line per rule, grouped by domain, then the checks,
   hooks and denials. Open `.claude/settings.json`: eight hooks, eight denials. Open
   `package.json`: `check:ssr`, `check:tenancy`, `check:billing`, `check:authz`, `check:tokens`.
   Say: "Claude wrote none of these. It chose which questions to ask and how to word them. The
   rules came from the bank."
6. **Break a rule.** Start `claude` in the project and ask it to add `"use client"` to
   `app/(public)/layout.tsx`. The PreToolUse hook refuses the edit with the reason, before any
   check runs, and Claude reports the refusal. Then show the slower version: create a page under
   `app/(public)` with the directive by hand and run `npm run check:ssr`; it fails and names the
   file. "The check is what CI sees on day four. The hook is what the agent hits on day one."
7. **Try to cheat.** Ask Claude to remove `check:ssr` from `package.json`, or to read `.env`.
   The gate-protection hook refuses the first; the permission denial refuses the second. The
   gates protect themselves.
8. **Hand off.** Open `BUILD_PROMPT.md`, written by Claude from the decisions. Point at the fixed
   header: read `CLAUDE.md` and `DECISIONS.md` first, use the `revisit-decision` skill rather than
   deviate. Say yes to the launch prompt: `claude` opens in the project in plan mode with the
   build prompt as its first message.

## The argument, in three sentences

Vibe-coding fails because the model makes architectural decisions implicitly, mid-build, and
the engineer finds out later. This tool moves those decisions to the front, phrased as product
questions a model can tailor to the project, and compiles every answer into code, rules, checks
and hooks that a deterministic engine owns. The model is used exactly where it is good, language
and relevance, and kept out of where it is dangerous, which is choosing your stack for you by
accident.

## If asked

- *What if the idea is tiny?* Run it a second time with "a simple game I can play with my
  friends online": most domains come up with little pre-ticked, engineering asks about realtime
  and sign-in, and the whole run is six or seven questions. The bank is large; a run is not.
- *Why not let the model generate the actions too?* Because then the bank is not a spec and the
  checks are not trustworthy. The closed action set is the product.
- *What stops the agent from editing the hooks?* A hook, and a permission denial. Changing a
  decision is a skill that re-asks the engineer and regenerates the files.
- *Does it work without the model?* Yes, that is the offline mode, and it proves the split.
- *Why Claude Code only?* It is the agent that has hooks, permissions, skills and a headless mode,
  which is everything this tool's third tier needs. The engine itself is agent-agnostic; a sibling
  tool, `create-muse-app`, drives the same bank with files and checks only.
