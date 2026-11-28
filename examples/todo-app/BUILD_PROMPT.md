# Build prompt for todo-app

Before anything else, read `CLAUDE.md` and `DECISIONS.md` in this repository. They record decisions
that were made deliberately. If a step below seems to require deviating from one, stop and ask
(the `revisit-decision` skill is the way to change one) instead of working around it. Hooks in
`.claude/settings.json` will refuse some deviations outright. Run `npm run check` before declaring any step done.

## Goal

Build the first working version of a personal todo app that one person runs on their own laptop: add, complete, edit, delete and undo-delete todos, stored in a local SQLite file. It must work end to end in the browser against the existing scaffold, with every decision in `DECISIONS.md` respected and `npm run check` passing.

## What exists already

The scaffold is generated and its decisions are recorded in `DECISIONS.md`. The rules are in `CLAUDE.md`; read both before writing code and follow them rather than this summary where they are more specific.

- **Audience:** just the owner. There is no sign-in, users table, sessions, tenancy, pricing, admin pages or email.
- **Data:** Drizzle over SQLite in a local file (better-sqlite3). `db/dialect.ts` provides `runAll()` for multi-statement writes.
- **Deletion:** soft delete with a 30-day window. Domain tables carry `deleted_at`, reads go through `withLive()` from `lib/soft-delete.ts`, and a purge route already exists for a future scheduler. No scheduler exists, so deleted rows are simply kept.
- **App shape:** routes live under `app/(app)` with a shared client shell and are not indexed. Mutations are server actions; there is no public API. Input is parsed with zod schemas from `lib/validate.ts`.
- **Interface:** plain HTML and Tailwind with no component kit. Light and dark follow the system through next-themes, with semantic colour tokens in `app/globals.css`. It uses the system font stack, one language, and is desktop only with a minimum supported width of 1024px.
- **No:** analytics, feature flags, uploads, realtime, logger, hosting or deployment config, CI, pre-commit hooks, Storybook.
- **Testing:** Vitest unit tests only; there are no browser tests.
- **Enforcement:** a Stop hook runs `npm run check:fast` and refuses to end the turn while it fails. Hooks also protect the checks, the hooks themselves and `.env` files.

## Build this first

1. **Confirm the baseline.** Read `CLAUDE.md` and `DECISIONS.md`, then run `npm run check`. Verify: it passes before you change anything; if it does not, fix that first and say what was wrong.
2. **Add the `todos` table.** Add it to the existing Drizzle schema with `id`, `title` (required), `due_date` (optional), `completed_at` (nullable), `created_at`, `updated_at` and `deleted_at`, then generate the migration with drizzle-kit. Verify: `npm run check:migrations` and `npm run check:soft-delete` pass.
3. **Define input schemas.** Add zod schemas in `lib/validate.ts` for create (trimmed, non-empty title with a sensible maximum length, optional due date), update, toggle complete, delete and restore. Verify: unit tests cover a valid input, an empty or whitespace title, an over-long title and a malformed id or date.
4. **Write the todo logic outside components.** Put it in a small module such as `lib/todos.ts`: list live todos through `withLive()`, create, rename or change due date, toggle completion, soft delete by setting `deleted_at`, and restore by clearing it. Put ordering (open before completed, then due date, then creation) and the all/active/completed filter in pure functions. Verify: unit tests show a soft-deleted todo disappears from the list and returns after restore, and that ordering and filtering are correct.
5. **Expose server actions.** Add one action per mutation: create, update, toggle, delete, restore. Each parses its input with the schemas from step 3 before touching the database and returns a plain error message on failure, with no stack trace or SQL. Verify: unit tests show invalid input is rejected without a write.
6. **Build the todo screen under `app/(app)`.** It needs:
   - an add form at the top;
   - the list with a checkbox to complete, inline title edit, optional due date and a delete button;
   - an all/active/completed filter and an empty state;
   - `router.refresh()` after each mutation;
   - due dates formatted with `Intl`.

   Verify: with `npm run dev`, a todo can be added, edited, completed, un-completed and deleted, and it survives a server restart.
7. **Add undo for delete.** After a delete, show an "Undo" control that calls the restore action with the id the client already holds. Do not build a scheduler or a new purge mechanism. Verify: delete then Undo brings the todo back in the same state, and the delete action never issues a hard delete.
8. **Finish the interface to the design decisions.**
   - Use only semantic colour tokens, in both light and dark, following the system setting.
   - Make every control reachable and operable by keyboard, with labels and visible focus.
   - Show a short notice that the app is desktop only when the window is narrower than 1024px.

   Verify: `npm run check:tokens` and `npm run check:lint` pass with zero warnings, and the screen is readable in both colour schemes.
9. **Run the full check and report.** Verify: `npm run check` passes, and your summary lists what was built, what was tested by unit tests and what was only checked by hand in the browser.

## Do not

- Add a login, a users table, sessions or any per-user storage.
- Add API route handlers for todos; mutations are server actions only.
- Hard delete a todo, or read todos without `withLive()`.
- Pass an async callback to `db.transaction()`, or build SQL from strings.
- Add polling, sockets, file uploads, analytics, feature flags, email, a logger or an i18n library.
- Add Playwright or any browser test, Storybook, a component kit or web fonts.
- Add deployment, hosting, CI or pre-commit configuration, or swap SQLite for another database.
- Use hex, rgb or named colours, or arbitrary Tailwind values, in components.
- Add a dependency without recording why in `DECISIONS.md`.
- Edit, weaken or skip any `check:*` script, hook or `.claude/settings.json` entry.
- Work around a decision. If one blocks you, use the `revisit-decision` skill.

## Done when

- `npm run check` passes in full, including the slow audit check that the Stop hook's `npm run check:fast` does not run.
- No check, hook or settings entry was changed to get there.
- With `npm run dev`, the owner can add, edit, complete, un-complete, delete and undo-delete a todo, filter the list, and still see the todos after restarting the server.
- The todo logic, validation schemas and server actions have unit tests, including the soft-delete and restore path.
- The schema change has a generated migration, and no dependency was added without a note in `DECISIONS.md`.
