# A run, step by step

What `create-claude-app <name> ["<one-line idea>"]` (`npx @vibe-cli/create-claude-app`) does, in order. This is the spec for the
CLI's main loop (`src/cli.ts`).

0. **The idea comes first.** If no idea was given on the command line, the first prompt asks for
   it: one line, what the product is. Everything after depends on it. "A simple game I can play
   with my friends online" should lead to most domains being pre-skipped; a marketplace should
   lead to pricing, tenancy and search being pre-ticked.
0b. **Depth.** *How thorough?* `quick` (only essentials, the rest defaulted), `standard`
   (every domain multiselect, pre-ticked), `thorough` (everything ticked). `--depth` sets it
   without asking; `--yes`, `--domains`, `--answers`, `--dry-run`, `--offline`, `--build` and the
   rest are listed in `README.md`. A user defaults file
   (`~/.config/create-claude-app/defaults.yaml`) may override any question's default or
   recommended value.
1. **Load and validate the bank.** Same validator as `npm run validate`. A broken bank stops
   the run before any question.
2. **Check the model.** If `claude` (or `$CLAUDE_BIN`) answers `--version`, model steps run
   through `claude -p` with the engineer's existing login. Otherwise, or with `--offline`,
   offline mode, announced once. There is no other provider. See `docs/claude-code.md`.
3. **Select.** Online: give Claude the idea and every question's id, topic, prompt and why; it
   returns which questions apply, with a reason each. Offline: all apply (quick depth: none).
   The result only pre-ticks the multiselects in step 4; it never answers a question.
4. **Ask, domain by domain, in `order`** (product management, administration, design, product
   engineering, devops).
   - Show the domain multiselect: one row per question topic, pre-ticked from step 3, with the
     model's reason beside each row. Topics already answered through `implies` are listed as
     already decided with their source and are not offered. Empty selection skips the domain.
   - For each ticked question in bank order: if its `requires` target is unanswered, pull that
     target forward and ask it first, saying why. If `requires` is unmet, mark it
     `not applicable`. Otherwise phrase it (online) or show the generic text, the `why`, and the
     options with the recommended one first and its consequence and verifier tier under it. Every
     question also offers: use the default, why is this asked, accept recommended for the rest of
     the domain, accept recommended for everything else. Progress shows as "4 of ~9" where the
     estimate shrinks as implications fire.
   - An answer may `implies` another question. If that question is unanswered, set it and mark
     it `implied by <id>`. If it was already answered differently, record a conflict and keep
     the explicit answer. If its `requires` is already unmet, skip it; if a later answer rules
     its `requires` out, it becomes `not applicable`, with what it implied in turn.
5. **Resolve and review.** Every question now has one of: `answered`, `implied`, `skipped`
   (take `default`, mark `defaulted, not asked`), `not applicable` (`requires` unmet). A review
   screen lists them all with status; the engineer may re-answer any by number, which drops the
   decisions the old answer implied and re-finalizes, then confirms. `--dry-run` stops here and
   prints what would be written.
6. **Scaffold.** Run the `base.yaml` scaffold command (`create-next-app`).
7. **Plan.** For each domain in order, for the always-on sections then for each question in
   bank order, collect the chosen option's actions into an in-memory plan: files, JSON merges,
   dependencies, scripts, rules, checks, env, notes, hooks, denials. Collisions are recorded as
   conflicts, never thrown.
8. **Write.** Templated files; `.claude/hooks/*.sh` from every `add_hook`; `.claude/settings.json`
   merged from the hooks and every `deny_permission` (an existing settings file keeps its own
   entries); JSON config fragments; `package.json` scripts and dependencies; `.prettierignore` and
   `.secretlintignore`; then the aggregates: `CLAUDE.md` grouped by domain, `AGENTS.md` as a pointer
   merged with create-next-app's notes, `DECISIONS.md` with one entry per question (status, value,
   reason, consequence, verifier, conflicts) and `decisions.json`, `.env.example`, `lib/env.ts`,
   `.github/workflows/ci.yml` if CI is on, `.lintstagedrc.json` if pre-commit is on. Templates
   that do not exist yet are listed in `DECISIONS.md` under "Not yet generated", never skipped
   silently.
9. **Install.** `npm install` once, then `prettier --write` once (create-next-app's own files
   are not prettier-clean).
10. **Verify.** Run `npm run check`. A fresh scaffold must pass its own checks. If it does not,
    the bank or templates are wrong, and the run says so instead of hiding it.
11. **Build prompt.** Online: Claude writes `BUILD_PROMPT.md` from the idea, `DECISIONS.md` and
    `CLAUDE.md`. Offline: a template fills in the same sections. The fixed header tells the agent
    to read `CLAUDE.md` and `DECISIONS.md` first and to use the revisit skill rather than deviate.
12. **Hand off.** Print the path, the number of decisions asked, implied and defaulted, the
    checks, hooks and denials installed, and offer to launch `claude` in the project with
    `BUILD_PROMPT.md` in plan mode (`--build` skips plan mode). Non-interactive runs (`--yes`,
    `--answers`) print the command instead.

## Revisiting

Inside a generated project, the `revisit-decision` skill (`.claude/skills/revisit-decision/`)
is how Claude Code changes one decision: find it in `decisions.json`, re-ask the engineer, record
the new answer, replay `--answers decisions.json` into a scratch folder and copy the delta. The
hooks that protect the gates refuse the agent's edits to `.claude/settings.json` and `check:*`
scripts on purpose, so that last step is the engineer's. See `docs/claude-code.md`.

## Error handling

- Replay (`--answers`) applies the file's `answered` entries in dependency order, so an answer
  whose `requires` target rules it out is recorded as not applicable; questions the file does not
  answer are defaulted (with `--yes`, answered with the recommended option). Implied and defaulted
  entries in the file are not replayed; they follow from the answers again. An `answered` entry
  for a question another entry implies is recorded as answered, and wins with a recorded conflict
  if it disagrees.
- Model errors never fail the run. They fall back to generic phrasing or the templated prompt
  and are reported at the end.
- Scaffold failure (create-next-app itself) stops the run; nothing else is attempted.
- A `write_file`, `add_script` or `add_check` collision (same path or name, different content or
  command) keeps the first, is recorded in `DECISIONS.md` under "File, script and check
  conflicts", and the run continues.
- An action vetoed by another answer's `suppress` is not applied; a note on the decision that
  wanted it says why (`docs/schema.md`, "Option").
- A failing `npm run check` at step 10 is reported as a scaffold bug with the failing check name.
