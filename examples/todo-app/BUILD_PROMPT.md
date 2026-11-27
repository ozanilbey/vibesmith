# Build prompt for todo-app

Before anything else, read `CLAUDE.md` and `DECISIONS.md` in this repository. They record decisions
that were made deliberately. If a step below seems to require deviating from one, stop and ask
(the `revisit-decision` skill is the way to change one) instead of working around it. Hooks in
`.claude/settings.json` will refuse some deviations outright. Run `npm run check` before declaring any step done.

## Goal

Build the first version of **todo-app**: a personal todo list that one person runs on their own laptop, storing everything in a local SQLite file. The MVP lets that person add, edit, complete, delete and undo-delete todos from a single desktop screen, with no accounts and nothing leaving the machine.

## What exists already

The scaffold is generated and its rules are in `CLAUDE.md`; every decision behind them is in `DECISIONS.md`. Read both before writing code. In short:

- **Data:** Drizzle over SQLite in a local file, on one machine. Deletion is soft: domain tables carry `deleted_at`, reads go through `withLive()` from `lib/soft-delete.ts`, and multi-statement writes go through `runAll()` from `db/dialect.ts`. A purge route already exists for a future scheduler; without one, deleted rows are simply kept.
- **No accounts:** no sign-in, no users table, no sessions. Teams, roles, audit log, admin pages, exports, pricing and privacy tooling are all not applicable.
- **App shape:** the product lives under `app/(app)` with a shared client shell. Mutations are server actions, there is no public API, and there is no realtime (`router.refresh()` after mutations). One language, with dates and numbers formatted through `Intl`.
- **Interface:** plain HTML and Tailwind with no component kit, a system font stack, and light and dark themes following the system via next-themes. Colours come only from the semantic tokens in `app/globals.css`. It is desktop only, with a minimum supported width of 1024px. Accessibility is best effort through lint.
- **Not included:** analytics, feature flags, email, uploads, Storybook, observability, hosting, CI, pre-commit hooks and dependency bots.
- **Verification:** Vitest unit tests only, with no browser tests. `npm run check` runs every gate, and a Stop hook refuses to end a turn while it fails.

## Build this first

1. **Add the `todos` table.** Define it in the Drizzle schema with `id`, `title`, optional `notes`, optional `due_date`, `completed_at`, `created_at`, `updated_at` and `deleted_at`, then generate the migration with drizzle-kit. *Verify:* `npm run check:migrations` and `npm run check:soft-delete` pass.
2. **Add the input schemas.** Put zod schemas for create, update, toggle-complete, delete and restore in `lib/validate.ts`; the title is trimmed, non-empty and length-capped, and the due date is optional and must be a valid date. *Verify:* unit tests show that an empty title, an over-long title and a malformed date are rejected.
3. **Write the data functions.** In a small module such as `lib/todos.ts`, add list, create, update, toggle complete, soft delete (sets `deleted_at`) and restore (clears `deleted_at` by id). Every read goes through `withLive()`. *Verify:* unit tests against a throwaway SQLite database show that a deleted todo disappears from the list, that restoring brings it back unchanged, and that toggling sets and clears `completed_at`.
4. **Write the pure list logic.** Add framework-free functions for filtering (all, active, completed), ordering (active first, then by due date, then by creation time) and an "overdue" test. *Verify:* unit tests cover each filter, the ordering and the overdue boundary.
5. **Expose server actions.** Each mutation parses its input with the zod schema, calls the data function and returns either the result or a plain error message with no stack trace or SQL. Load the list using the read pattern the `app/(app)` shell already uses; do not add a route handler. *Verify:* unit tests show that invalid input returns an error and writes nothing.
6. **Build the todo screen under `app/(app)`.** It has:
   - an add form with title and optional due date, which submits on Enter;
   - the list, with a checkbox to complete each todo, inline editing of title, notes and due date, and a delete button;
   - an "Undo" control shown after a delete, which calls the restore action;
   - all / active / completed filter controls and a count of remaining todos;
   - an empty state.

   Use native form elements with labels so everything works by keyboard. Call `router.refresh()` after each mutation, and format due dates with `Intl.DateTimeFormat`. *Verify:* `npm run dev`, then add, edit, complete, delete and undo a todo; restart the server and confirm the data is still there.
7. **Finish the presentation.** Use only semantic tokens so the screen reads correctly in light and dark, mark overdue todos with a token-based style plus text (not colour alone), and show a short notice that the app is designed for windows 1024px or wider. *Verify:* switch the system theme and check both schemes; `npm run check:tokens` and `npm run check:lint` pass.

## Do not

- Add a login, a users table, sessions or any per-user storage.
- Hard-delete todos, query the table without `withLive()`, or build SQL from strings.
- Add a REST or JSON API, route handlers for todo mutations, polling, sockets or sync.
- Add deployment config, Docker files, CI workflows, pre-commit hooks or a Postgres option.
- Add Playwright or other browser tests, a component kit, web fonts, Storybook, analytics, feature flags, email, uploads or an i18n library.
- Use raw colour values or arbitrary Tailwind values in components, or build phone layouts.
- Add a dependency without recording why in `DECISIONS.md`, or weaken a check or hook to get past it. If a decision is in the way, use the `revisit-decision` skill.

## Done when

- A person can run the app locally and add, edit, complete, filter, delete and undo-delete todos, and the data survives a restart.
- The validation, data functions and list logic from steps 2 to 5 have unit tests.
- `npm run check` passes in full, with no check, hook or setting altered to get there.
