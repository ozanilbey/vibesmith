# A run, step by step

What `npx create-claude-app <name> ["<one-line idea>"]` does, in order. This is the spec for the
CLI's main loop.

0. **The idea comes first.** If no idea was given on the command line, the first prompt asks for
   it: one line, what the product is. Everything after depends on it. "A simple game I can play
   with my friends online" should lead to most domains being pre-skipped; a marketplace should
   lead to pricing, tenancy and search being pre-ticked.
0b. **Depth.** *How thorough?* `quick` (only essentials, the rest defaulted), `standard`
   (every domain multiselect, pre-ticked), `thorough` (everything ticked). `--depth` sets it
   without asking; `--yes`, `--domains`, `--answers` and `--dry-run` are described in
   `docs/decisions.md` D15. A user defaults file may override any question's default or
   recommended value.
1. **Load and validate the bank.** Same validator as `npm run validate`. A broken bank stops
   the run before any question.
2. **Check the model.** Prefer Claude Code: if `muse` is on the path and signed in, model steps run
   through `muse exec`. Otherwise read `.env` for the API adapter. Neither: offline mode,
   announced once. A configured model id without `muse` in it: exit with an error. See
   `docs/muse.md`.
3. **Select.** Online: give Muse the idea and every question's id, topic, prompt and why; it
   returns which questions apply, with a reason each. Offline: all apply. The result only
   pre-ticks the multiselects in step 4; it never answers a question.
4. **Ask, domain by domain, in `order`** (product management, administration, design, product
   engineering, devops).
   - Show the domain multiselect: one row per question topic, pre-ticked from step 3, with the
     model's reason beside unticked rows. Topics already answered through `implies` show as
     answered with their source and cannot be ticked. `a` ticks all, `s` skips all. A domain
     where the model pre-ticked nothing is presented with skip pre-selected and its reason.
   - For each ticked question in bank order: if its `requires` target is unanswered, pull that
     target forward and ask it first, saying why. If `requires` is unmet, mark it
     `not applicable`. Otherwise phrase it (online) or show the generic text, the `why`, and the
     options with the recommended one first and its consequence under it. `a` here accepts the
     recommended answer for the rest of the domain.
   - An answer may `implies` another question. If that question is unanswered, set it and mark
     it `implied by <id>`. If it was already answered differently, record a conflict and keep
     the explicit answer.
5. **Resolve and review.** Every question now has one of: `answered`, `implied`, `skipped`
   (take `default`, mark `defaulted, not asked`), `not applicable` (`requires` unmet). A review
   screen lists them all with status; the engineer may re-answer any by number, then confirms.
   `--dry-run` stops here and prints what would be written.
6. **Scaffold.** Run the `base.yaml` scaffold commands, then its `files`, `dependencies`,
   `checks`, `rules`, `env`.
7. **Apply.** For each domain in order, for the always-on sections then for each question in
   bank order, run the chosen option's actions. Collect dependencies, scripts, checks, rules, env
   and notes rather than touching `package.json` repeatedly.
8. **Write the aggregates.** `package.json` scripts (`check:*` and `check`), dependencies,
   `.env.example`, `lib/env.ts`, `AGENTS.md` grouped by domain, `.github/workflows/ci.yml` if CI
   is on, `.lintstagedrc.json` if pre-commit is on, `.claude/hooks.json` and `.claude/hooks/*` from
   every `add_hook`, `DECISIONS.md` with one entry per question (status, value, reason,
   consequence, verifier, conflicts) and `decisions.json` with the same data for `--answers` and
   `revisit`.
9. **Install.** `npm install` once.
10. **Verify.** Run `npm run check`. A fresh scaffold must pass its own checks. If it does not,
    the bank or templates are wrong, and the run says so instead of hiding it.
11. **Build prompt.** Online: Muse writes `BUILD_PROMPT.md` from the idea, `DECISIONS.md` and
    `AGENTS.md`. Offline: a template fills in the same sections. The fixed header tells the agent
    to read both files first and to stop and ask before deviating from a recorded decision.
12. **Hand off.** Print the path, the number of decisions asked, implied and defaulted, the
    checks and hooks installed, and offer to launch `muse` in the project with `BUILD_PROMPT.md`
    (or print the command for another agent).

## Revisiting

`create-claude-app revisit <domain>` re-asks one domain against an existing project: it reads
`DECISIONS.md`, asks the questions whose status is `defaulted` or whose answer the engineer wants
to change, and applies only the delta. Files already present are never overwritten; the delta is
reported for manual merge. This is out of scope for the first build but the data model supports
it, which is why `DECISIONS.md` records status per question.

## Error handling

- Model errors never fail the run. They fall back to generic phrasing or the templated prompt
  and are reported at the end.
- Scaffold failure (create-next-app itself) stops the run; nothing else is attempted.
- A `write_file` collision is recorded in `DECISIONS.md` under "Conflicts" and the run continues.
- A failing `npm run check` at step 10 is reported as a scaffold bug with the failing check name.
