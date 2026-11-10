# Lessons from authoring the bank (2026-11-09)

Things that cost time or changed the design. Apply them from the start here.

1. **The gate/advisory honesty check earns its keep.** First validator run: 11 of 86 options
   claimed `gate` with no check. Resolutions fell into three kinds, which is a useful taxonomy
   for the Claude Code bank too: (a) an existing check already enforces it, so name that check
   (`lint` for no-console and i18n literals; `billing` tests for trial boundaries; `auth` tests
   for invite-only signup); (b) nothing can enforce it post hoc, so say `advisory` (migrations
   on deploy, pre-commit hooks); (c) add a small real check (`ci-config`: the workflow still runs
   `npm run check`). Kind (b) is exactly where Claude Code hooks move things to `blocked`.

2. **YAML bites in two places.** A plain scalar containing `: ` becomes a nested key (one rule
   text failed the parse). Bare `yes`/`no` option values parse as booleans. Quote colons; never
   use yes/no/on/off/true/false as values. Consider JSON5 or TOML if the bank grows, or keep
   YAML and run the validator on every save.

3. **Config files that are code need a seam.** `next.config.ts` and `eslint.config.mjs` cannot
   be `merge_json`ed. The base rewrites them to import JSON fragments under `config/`. Claude
   Code's `.claude/settings.json` is JSON, so hooks and permissions merge natively; that is a
   real advantage for this tool.

4. **`next lint` is gone.** Recent Next.js removed it; the lint check is `eslint . --max-warnings 0`.
   Re-verify library CLI surfaces when templates are written; the bank was authored from memory
   of current versions and the templates step is where it gets tested.

5. **145 templates is the real cost.** The bank took an afternoon; the templates (one per
   `write_file` key, see `templates/MANIFEST.md`) are the bulk of CLI work and must each render
   into a scaffold that passes its own checks (`docs/flow.md` step 10). Share them between the
   two tools; see 04-shared-core.md. Author them with the agent, verify with the scaffold's own
   `npm run check`.

6. **Defaults differ from recommendations and that needs explaining.** Skipped tenancy defaults to
   `single` though `teams` is recommended; skipped uploads default to `none`. The generated
   `docs/defaults.md` shows both side by side. Without that table the behaviour looks arbitrary.

7. **`implies` needs conflict handling from day one.** `pe.realtime=websocket` implies
   `do.hosting=docker`; `pe.database=sqlite` implies `do.hosting=none`. If the engineer already
   answered hosting, the explicit answer wins and the conflict is recorded. Decide this before
   writing the engine, not after.

8. **Check names are a namespace.** Two options adding `check:lint` must use the identical
   command, or the validator fails. This is how "an existing check enforces it" stays honest.

9. **Scope the model's job narrowly and it stays cheap.** Three calls per run (select, phrase,
   build prompt), structured output, fallback on invalid JSON, model errors never fail the run.
   Same for Claude Code via `claude -p`.

10. **The generated readable bank (`docs/bank.md`) is what people actually read.** Build it
    first in the new repo; it is the artifact to show, the YAML is the artifact to run.

11. **Gates became multiselects, and domain order became dependency order** (later on
    2026-11-09, decisions D11 to D13 in create-muse-app). A yes/no gate hid that "business
    decisions" contained pricing, which is code. The multiselect over question topics, pre-ticked
    by the model's select step from the one-line idea, fixed that. Ordering product management,
    administration and design before engineering lets business answers imply architecture (seat
    pricing implies teams) and shortens engineering by two or three questions; `requires` may
    point forward and the engine pulls the target forward. The idea is the first prompt because
    every pre-tick depends on it. All of this is agent-agnostic and transfers as is.
