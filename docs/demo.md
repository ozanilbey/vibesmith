# Demo script

Audience: the Meta Superintelligence team. Time: 90 seconds of running software, then the
argument. The point is not the scaffold; everyone has a scaffolder. The point is that the model
asks and rules decide, and that you can see the seam.

## Setup before the room

- Claude Code installed and signed in (`muse --version`), or `.env` with a Muse model id for the
  API fallback. Without either the run is offline: generic wording, same decisions, same checks.
- A full run takes about three minutes (create-next-app, npm install, 26 checks). Either run it
  live while talking, or pre-generate a project before the room and show the questions live
  with `--dry-run`, which stops after the review screen and writes nothing.
- Idea line: `a marketplace where researchers publish and sell fine-tuned models`.
- Verified on 2026-11-09: the recommended-answers run passes all generated checks on a fresh
  scaffold; see `docs/learnings.md` section 6.

## Beats

1. **Run it.** `npx create-claude-app modelmarket "a marketplace where researchers publish and
   sell fine-tuned models"`. The first multiselect appears: *Which business and pricing decisions
   do you want to handle now?* with pricing, trial, signup and privacy pre-ticked and analytics,
   feature flags and email unticked, each with Muse's one-line reason. Say: "It read the idea.
   I have not answered anything yet." Accept the selection.
2. **Seat pricing.** Pick per-seat. Point out the line that appears: *teams: implied by pricing*.
   A business answer just made an architecture decision, and it is recorded as such.
3. **Skip a domain.** At the administration multiselect press `s`. Say: "I did not answer. It
   still decided." Open `DECISIONS.md` afterwards and show `ad.audit: log, defaulted, not asked`,
   and that the audit table and helper exist anyway, with a test. That is the "however many
   questions you answer, it decides" rule.
4. **The question that proves the idea.** In engineering, `teams` is already answered. Muse has
   rephrased `pe.rendering` as *Should people be able to find model pages through Google?* Point
   at the words "model pages": the model knew the entity. Pick the recommended answer. Read the
   consequence line aloud: a check renders every public route without JavaScript and fails if
   the content is missing. Press `a` for the rest of engineering and for devops.
5. **Show the seam.** Open `AGENTS.md`: one line per rule, grouped by domain. Open `package.json`:
   `check:ssr`, `check:tenancy`, `check:billing`, `check:authz`, `check:tokens`. Say: "Muse wrote
   none of these. It chose which questions to ask and how to word them. The rules came from the
   bank."
6. **Break a rule.** Create `app/(public)/models/page.tsx` starting with `"use client"`. Run
   `npm run check:ssr`. It fails and names the file. "This is what the agent hits on day four
   instead of you finding it on day forty." With Claude Code running in the project, ask it to make
   that same page a client component: the PreToolUse hook in `.claude/hooks.json` refuses the edit
   with the reason, before any check runs. That is the difference between a gate and a block.
7. **Hand off.** Open `BUILD_PROMPT.md`, written by Muse from the decisions. Point at the fixed
   header: read `AGENTS.md` and `DECISIONS.md` first, stop and ask before deviating.

## The argument, in three sentences

Vibe-coding fails because the model makes architectural decisions implicitly, mid-build, and
the engineer finds out later. This tool moves those decisions to the front, phrased as product
questions a model can tailor to the project, and compiles every answer into code, rules and
checks that a deterministic engine owns. The model is used exactly where it is good, language
and relevance, and kept out of where it is dangerous, which is choosing your stack for you by
accident.

## If asked

- *What if the idea is tiny?* Run it a second time with "a simple game I can play with my
  friends online": most domains come up with skip pre-selected, engineering asks about realtime
  and sign-in, and the whole run is six or seven questions. The bank is large; a run is not.
- *Why not let the model generate the actions too?* Because then the bank is not a spec and the
  checks are not trustworthy. The closed action set is the product.
- *Why Muse only?* The tool is built for this event and this team; the guard is in code. The
  architecture is provider-agnostic, the policy is not.
- *What about Claude Code or other agents?* The output is agent-agnostic: `AGENTS.md`, checks,
  and a build prompt. Agent-specific enforcement (hooks) is a separate tool.
- *Does it work without the model?* Yes, that is the offline mode, and it proves the split.
