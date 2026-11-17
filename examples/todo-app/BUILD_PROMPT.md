# Build prompt for todo-app

Before anything else, read `CLAUDE.md` and `DECISIONS.md` in this repository. They record decisions
that were made deliberately. If a step below seems to require deviating from one, stop and ask
(the `revisit-decision` skill is the way to change one) instead of working around it. Hooks in
`.claude/settings.json` will refuse some deviations outright. Run `npm run check` before declaring any step done.

## Goal

Build the first usable version of a personal todo app that runs on one laptop against a local SQLite file: add, edit, complete, and delete todos with undo, plus a filtered list that survives restarts. It has a single user with no accounts, and every decision in `DECISIONS.md` holds as recorded.

## What exists already

The scaffold is generated and its checks are in place. Read `CLAUDE.md` and `DECISIONS.md` before writing code; the rules there apply in full and are not repeated here. The decisions that shape this MVP are:

- **Local tool:** Drizzle over SQLite in a local file. Hosting is undecided, so there are no deployment files. There is no CI and no pre-commit; checks are npm scripts you run yourself.
- **No accounts:** there is no auth, no sessions, and no users table. Tenancy, roles, audit log, admin pages, exports, pricing, signup, and privacy are all not applicable.
- **Soft delete (gate):** domain tables carry `deleted_at`, reads go through `withLive()` from `lib/soft-delete.ts`, and deletes set the column. A purge route already exists for a future scheduler; without one, deleted rows are simply kept.
- **Rendering:** the product lives under `app/(app)`, client rendered inside the shared client shell, and is not indexed.
- **Mutations:** server actions only, since there is no public API. Input is parsed with zod schemas from `lib/validate.ts`. There is no realtime; call `router.refresh()` after a mutation.
- **Interface:** plain HTML and Tailwind with no component kit. Light and dark follow the system through next-themes. Colours come only from the semantic tokens in `app/globals.css` (gate: `check:tokens`). The font is the system stack.
- **Layout and accessibility:** desktop only, with a minimum supported width of 1024px that the product must state. Accessibility is best effort, enforced by lint.
- **Language:** one language, so strings may be inline. Dates and numbers are formatted with `Intl`.
- **Testing:** Vitest unit tests only, with no browser tests. Logic stays out of components so it can be tested.
- **Not included:** analytics, feature flags, email, uploads, observability, Storybook, and dependency bots.
- **Stop check:** a Stop hook runs `npm run check` and refuses to end the turn while it fails.

## Build this first

1. **Confirm the baseline.** Inspect the scaffold to find the Drizzle schema location, `db/dialect.ts`, `lib/soft-delete.ts`, `lib/validate.ts`, the `app/(app)` shell, and the existing tests. Run `npm run check` and confirm it passes before changing anything.

2. **Add the `todos` table.** Put it beside the existing schema, using the helpers in `db/dialect.ts`, with these columns: `id`, `title`, `due_date` (nullable), `completed_at` (nullable), `created_at`, `updated_at`, `deleted_at`. Generate the migration with drizzle-kit and apply it to the local database. *Verify:* `check:migrations` and `check:soft-delete` pass.

3. **Write the todo input schemas.** Build them from `lib/validate.ts`: title trimmed and 1 to 200 characters, optional due date as a calendar date, and id for the actions that target one todo. *Verify:* unit tests cover an empty title, a whitespace-only title, an over-long title, and an invalid date.

4. **Write the list logic as pure functions** in a `lib/todos` module, with no React and no database:
   - filter by `active`, `completed`, or `all`;
   - sort open todos by due date, with undated ones last, then by creation time;
   - classify each todo as overdue, due today, upcoming, or undated, relative to a date passed in as an argument.

   *Verify:* unit tests cover each function, including the day boundary for "overdue".

5. **Write the data layer and server actions.** Add one read function that lists todos through `withLive()`. Add the actions `createTodo`, `updateTodo` (title and due date), `toggleTodo` (sets or clears `completed_at`), `deleteTodo` (sets `deleted_at`), and `restoreTodo` (clears `deleted_at`). Every action parses its input with the zod schemas first and returns a typed result, either success or field errors. *Verify:* unit tests against a temporary SQLite database show that a created todo is listed, a deleted todo is no longer listed but its row still exists, a restored todo is listed again, and invalid input is rejected without writing.

6. **Build the todo screen under `app/(app)`.** *Verify:* by running the app, every action below works with the keyboard alone and the list is intact after a server restart.
   - an add form with title and optional due date, where Enter submits and focus returns to the title field;
   - the list, with a checkbox on each row to complete or reopen;
   - inline editing of title and due date, where Enter saves and Escape cancels;
   - a delete button on each row;
   - a filter control for Active, Completed, and All, with an open-item count;
   - `router.refresh()` after every mutation and validation errors shown inline next to the field.

7. **Add undo for delete.** After a delete, show a dismissible notice with an "Undo" button that calls `restoreTodo`, announced through an ARIA live region. *Verify:* delete then Undo returns the todo to its place with its completion state and due date unchanged.

8. **Finish the presentation.** *Verify:* the screen reads correctly in both colour schemes and `check:tokens` passes.
   - format due dates with `Intl.DateTimeFormat`;
   - mark overdue and due-today items using semantic tokens only, adding any new token as a CSS variable in `app/globals.css` mapped in the Tailwind theme, for both schemes;
   - add empty states for "no todos yet" and "nothing in this filter";
   - show a visible note below 1024px that the app is designed for desktop widths of 1024px and up.

9. **Make the app easy to start.** Have the root route lead straight to the todo screen. Add a short "Run it locally" section to the README covering install, migrate, start, and where the SQLite file lives. *Verify:* a fresh clone that follows those steps reaches a working todo list.

## Do not

- Do not add a login, a users table, sessions, or any per-user scoping.
- Do not hard-delete todos or read them without `withLive()`. Do not build a scheduler or cron for the purge route, and do not build a "trash" view; undo is the only recovery path in this version.
- Do not add route handlers for todo operations, a REST or JSON API, polling, sockets, or optimistic sync machinery.
- Do not add a component kit, web fonts, Storybook, or raw colour values (hex, rgb, named) in components.
- Do not add Playwright or any browser test. Do not add phone layouts or phone viewport work.
- Do not add analytics, feature flags, email, file uploads, a logger or error tracker, or an i18n library.
- Do not add deployment config, Dockerfiles, CI workflows, or pre-commit hooks.
- Do not add a dependency without recording why in `DECISIONS.md`. Nothing in this MVP should need one.
- Do not weaken, skip, or edit any `check:*` script, hook, or `.claude/settings.json` entry. If a decision blocks the work, use the `revisit-decision` skill instead of working around it.

## Done when

- `npm run check` passes in full, with no check altered and no lint warning suppressed.
- All of this works in the running app with the keyboard alone: add a todo with and without a due date, edit it, complete and reopen it, filter the list, delete it, and undo the delete.
- Todos persist in the local SQLite file across restarts, and a deleted todo still exists in the database with `deleted_at` set.
- The schemas, list logic, and server actions from steps 3 to 5 have Vitest unit tests, and components contain no logic that those tests do not reach.
- The screen is correct in light and dark, and the 1024px minimum width is stated in the product.
- The README's local run instructions work from a fresh clone.
