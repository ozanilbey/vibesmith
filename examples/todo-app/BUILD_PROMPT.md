# Build prompt for todo-app

Before anything else, read `CLAUDE.md` and `DECISIONS.md` in this repository. They record decisions
that were made deliberately. If a step below seems to require deviating from one, stop and ask
(the `revisit-decision` skill is the way to change one) instead of working around it. Hooks in
`.claude/settings.json` will refuse some deviations outright. Run `npm run check` before declaring any step done.

## Goal

Build the first working version of a personal todo app that one person runs on their own laptop: add, edit, complete, delete and undo todos, stored in a local SQLite file. It has no accounts, no hosting and no external services, and it must fit inside the decisions already recorded in DECISIONS.md.

## What exists already

The scaffold is generated and its checks should be green before you start. Read `CLAUDE.md` and `DECISIONS.md` first; the rules there apply and are not repeated here. The decisions that shape this build are:

- **Audience and sign-in:** just one person, so there is no sign-in, no users table and no sessions. Pricing, signup, privacy, tenancy, roles, audit log, admin pages and exports are not applicable.
- **Database:** Drizzle over SQLite in a local file, on one machine. Hosting is undecided and there are no hosting files, although a health route exists.
- **Deletion:** soft delete, with rows kept for 30 days. Domain tables carry `deleted_at`, reads go through `withLive()` from `lib/soft-delete.ts`, and a purge route exists for a scheduler to call. No scheduler exists, so rows are simply kept.
- **Mutations:** server actions only, with no public API. Input is parsed with zod schemas from `lib/validate.ts`.
- **Rendering:** routes live in `app/(app)` with a shared client shell, and nothing is indexed.
- **Realtime:** none. Call `router.refresh()` after mutations.
- **Design:**
  - Plain HTML and Tailwind, with no component kit.
  - Light and dark themes follow the system through next-themes.
  - Colours come from the semantic tokens in `app/globals.css`.
  - The system font stack is used.
  - Accessibility is best effort, through lint.
  - Desktop only, with a minimum supported width of 1024px that the product must state.
- **Language:** one language, with inline strings. Dates and numbers are formatted through `Intl`.
- **Testing and operations:**
  - Vitest unit tests only.
  - No CI and no pre-commit hooks.
  - No analytics, feature flags, email, uploads or observability.
  - A Stop hook blocks the end of a turn while `npm run check` fails.

## Build this first

1. **Confirm the baseline.** Run `npm run check` before changing anything, and fix nothing that is not broken. *Verify:* it passes on the untouched scaffold. If it does not, report the failure before you build.

2. **Add the `todos` table.** Put it where the scaffold keeps its Drizzle schema, then generate the migration with drizzle-kit. Use these columns:
   - `id`
   - `title`
   - `due_date` (nullable)
   - `completed_at` (nullable)
   - `created_at`
   - `updated_at`
   - `deleted_at` (nullable)

   *Verify:* `check:migrations` and `check:soft-delete` pass, and the migration applies to a fresh local database file.

3. **Add the zod schemas to `lib/validate.ts`.** Cover creating a todo (title trimmed, 1 to 200 characters, optional due date), updating a todo, and a todo id. *Verify:* unit tests show that empty, whitespace-only and over-long titles and malformed dates are rejected, and that valid input is accepted.

4. **Write the data layer in one small module, such as `lib/todos.ts`.** Follow the `db/dialect.ts` rules in `CLAUDE.md` for any write of several statements. It needs these functions:
   - `listTodos`: reads through `withLive()`, with open todos first, then by due date, then by creation time.
   - `createTodo`
   - `updateTodo`
   - `setCompleted`
   - `deleteTodo`: sets `deleted_at`.
   - `restoreTodo`: clears `deleted_at` for a given id.

   *Verify:* unit tests against a throwaway SQLite database, following the pattern in `tests/soft-delete`. They must show that a deleted todo disappears from `listTodos`, that its row still exists, and that `restoreTodo` brings it back.

5. **Add a server action for each mutation.** The actions are create, update, complete or reopen, delete and restore. Each one parses its input with the schemas from step 3 before calling the data layer. Each returns a small typed result of success or field errors, with no stack traces or SQL. *Verify:* unit tests call the actions with invalid input and get a validation error, with nothing written.

6. **Build the todo screen under `app/(app)`.** Keep sorting, filtering and date logic in plain functions outside the components. Call `router.refresh()` after every mutation. The screen needs:
   - a list of todos;
   - an add form at the top that submits on Enter;
   - a real checkbox to complete or reopen a todo;
   - inline title editing that saves on Enter and cancels on Escape;
   - a delete button on each todo.

   *Verify:* each action works by hand with the keyboard alone, and the change is still there after a page reload.

7. **Add undo for delete.** After a delete, show a dismissible notice with an Undo button that calls the restore action with the id the client already holds. Announce the notice with an appropriate ARIA live region. *Verify:* delete then Undo returns the todo to its place, and a deleted todo that is not restored stays hidden after a reload.

8. **Add filters and due dates.** Add an All / Open / Done filter with a count of open todos. Show due dates formatted with `Intl.DateTimeFormat`, and mark overdue open todos with a semantic token. *Verify:* unit tests cover the filter function, the ordering and the overdue rule, including a todo due today, which is not overdue.

9. **Finish the shell.** Check that both light and dark schemes render correctly from tokens alone. State the 1024px minimum width in the product, for example with a short notice shown below that width. Update the README with the exact commands to migrate the database and start the app locally. *Verify:* switching the system theme switches the app, `check:tokens` passes, and the README commands work from a clean checkout.

## Do not

- Do not add a login, a users table, sessions or any per-user storage.
- Do not add Postgres, deployment config, Docker files, CI workflows or pre-commit hooks.
- Do not expose todos through route handlers or any `/api` endpoint. Mutations are server actions.
- Do not hard delete todos anywhere outside the existing purge job, and do not read domain rows without `withLive()`.
- Do not add polling, sockets or any other realtime mechanism.
- Do not add a component kit, web fonts, Storybook, or raw colour values or arbitrary Tailwind values in components.
- Do not add analytics, feature flags, email, file uploads, an i18n library, a logger or Playwright tests.
- Do not build phone layouts or add phone viewport work.
- Do not add a dependency without recording why in DECISIONS.md.
- Do not weaken, skip or edit any check, hook or settings entry.
- Do not work around a decision. If one blocks you, use the `revisit-decision` skill.

## Done when

- `npm run check` passes in full, with every `check:*` script green, no warnings suppressed and no check altered.
- Every step above has met its own verification, with new unit tests for validation, the data layer, the server actions, and the filter, ordering and overdue logic.
- A manual pass succeeds on a fresh database: add a todo, edit it, give it a due date, complete and reopen it, delete it, undo the delete, then restart the app and find the data still there.
- The app follows the system light or dark preference, and the product states the 1024px minimum width.
- DECISIONS.md is unchanged, apart from any dependency you recorded there or any change made through the `revisit-decision` skill.
