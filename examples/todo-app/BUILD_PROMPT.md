# Build prompt for todo-app

Before anything else, read `CLAUDE.md` and `DECISIONS.md` in this repository. They record decisions
that were made deliberately. If a step below seems to require deviating from one, stop and ask
(the `revisit-decision` skill is the way to change one) instead of working around it. Hooks in
`.claude/settings.json` will refuse some deviations outright. Run `npm run check` before declaring any step done.

## Goal

Build the first usable version of a personal todo app that runs on the owner's laptop: one person adds, completes, edits, deletes and restores todos in a browser, with data kept in a local SQLite file. The scaffold, rules and checks already exist; your job is to add the todo feature on top of them without changing any recorded decision.

## What exists already

Read `DECISIONS.md` and `CLAUDE.md` before writing code. `CLAUDE.md` is the rules file and applies in full; this prompt does not repeat it. The decisions that shape this build:

- **Local tool, no hosting.** Drizzle over SQLite in a local file. No deployment config; a health route exists and stays.
- **No accounts.** No login, sessions, users table or per-user storage. Tenancy, roles, audit log, admin pages, pricing and signup are all not applicable.
- **Soft delete, 30 days.** Domain tables carry `deleted_at`, reads go through `withLive()` from `lib/soft-delete.ts`, deletes set the column, and hard deletes happen only in the purge route. No scheduler is wired, so rows are kept until one is added. `check:soft-delete` verifies that domain schemas include the column.
- **Client-rendered app shell.** Product screens live under `app/(app)` and may be client components. `robots.txt` disallows the app.
- **Server actions for mutations.** No public API. After a mutation, call `router.refresh()`; there is no realtime or polling.
- **Plain HTML and Tailwind, no component kit.** Light and dark themes follow the system through next-themes. Colours come only from the semantic tokens in `app/globals.css`, and `check:tokens` fails on raw colour values.
- **System font stack, single language.** Strings may be inline; dates and numbers are formatted with `Intl`.
- **Desktop only.** Minimum supported width is 1024px, and the product must say so.
- **Accessibility is best effort.** Lint warnings only, but with no kit every interactive element needs keyboard handling and ARIA.
- **Unit tests only.** Vitest, no Playwright. Keep logic out of components so it can be tested.
- **No analytics, feature flags, email, uploads, observability, CI, pre-commit hooks or dependency bot.**
- **Stop hook blocks.** A turn cannot end while `npm run check` fails.

## Build this first

1. **Add the `todos` table.** Define it in the Drizzle schema with an id, a title, a nullable `completed_at`, `created_at`, `updated_at` and `deleted_at`. Generate the migration and apply it to the local SQLite file. Verify: `check:migrations` and `check:soft-delete` pass.

2. **Add input schemas.** In `lib/validate.ts`, add zod schemas for creating a todo (title trimmed, non-empty, capped at 200 characters), renaming one, and the id-only actions. Verify: unit tests show that empty, whitespace-only and over-long titles are rejected and that a valid title is trimmed.

3. **Write the data layer.** Create a small module of plain functions over Drizzle: list live todos, list deleted todos, create, rename, set or clear completion, soft delete and restore. Reads of live todos go through `withLive()`. Verify: unit tests against a temporary SQLite database show that a soft-deleted todo disappears from the live list, appears in the deleted list, and returns after restore.

4. **Add the server actions.** Write one action each for create, rename, toggle complete, delete and restore. Each parses its input with the schemas from step 2 before calling the data layer, and returns a typed result containing either the data or a plain error message with no internals. Verify: unit tests show that invalid input returns an error result and writes nothing.

5. **Build the main list screen under `app/(app)`.** It has an add form at the top, open todos below (newest first), and completed todos in a separate group underneath. Each row has a checkbox to toggle completion, an inline rename and a delete button. Call `router.refresh()` after each mutation. Show an empty state when there are no todos. Verify: with `npm run dev`, a todo can be added, renamed, completed, uncompleted and deleted, and the list is still correct after a page reload.

6. **Build the "Recently deleted" view.** It lists soft-deleted todos with the date each was deleted, formatted with `Intl.DateTimeFormat`, and a restore button. State that items are kept for 30 days. Verify: a deleted todo appears here, and restoring it returns it to the main list in its previous completed or open state.

7. **Make it keyboard-usable and themed.** Enter submits the add form and the rename, Escape cancels a rename, and every control is reachable by Tab with a visible focus style and an accessible name. Use only semantic token classes. Verify: the full add, rename, complete, delete and restore flow works without a mouse in both light and dark system settings, and `check:tokens` and `check:lint` pass.

8. **State the desktop-only limit.** Below 1024px, show a short notice that the app is built for desktop widths of 1024px and above. Verify: narrowing the window below 1024px shows the notice, and widening it hides the notice.

9. **Update the README.** Document how to run the app locally, where the SQLite file lives, and that deleted todos are kept until a scheduler is added to call the purge route. Verify: following the README from a clean clone gets a working app.

## Do not

- Add a login, a users table, sessions or any per-user scoping.
- Hard delete todos anywhere outside the existing purge route, or read todos without `withLive()` except in the "Recently deleted" view.
- Add route handlers for todo operations; mutations are server actions.
- Add polling, sockets or any other realtime mechanism.
- Add a component kit, web fonts, raw colour values or arbitrary Tailwind values.
- Add Playwright or other browser tests, Storybook, analytics, feature flags, email, uploads, a logger or CI config.
- Add deployment or hosting files, or swap SQLite for another database.
- Add a dependency without recording the reason in `DECISIONS.md`; the MVP should not need any.
- Edit, weaken or skip a `check:*` script, a hook or `.claude/settings.json`.
- Work around a decision. If one blocks you, use the `revisit-decision` skill and say so.
- Add features beyond this list, such as due dates, tags, projects, search or drag-and-drop ordering.

## Done when

- `npm run check` exits with zero, with every check passing and none altered.
- All nine steps are complete and each step's verification has been performed.
- The new unit tests cover the validation schemas, the data layer (including the soft delete and restore round trip) and the invalid-input paths of the server actions.
- A person can run the app locally, add a todo, complete it, rename it, delete it, find it under "Recently deleted" and restore it, and all state survives a server restart.
- Your final message lists what was built, any step you could not verify and why, and the known gap that purging needs a scheduler.
