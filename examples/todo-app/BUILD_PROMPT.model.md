<!-- Model-written build prompt, generated 2026-11-16 by sending the same prompt the CLI builds to claude -p over stdin.
     The CLI's own BUILD_PROMPT.md in this folder is the offline template because the adapter's call fails; see REVIEW.md. -->

# Build prompt: todo-app MVP

## Goal

Build the first working version of a personal todo app that one person runs on their own laptop: add tasks, tick them off, edit them, delete them and get them back. It must work end to end against the local SQLite file, with no accounts and no external services.

## What exists already

The scaffold is generated and its decisions are recorded in `DECISIONS.md`; the rules that follow from them are in `CLAUDE.md`. Read both before writing code and follow the rules file as written.

- **Stack:** Next.js app router, Drizzle over SQLite in a local file, Tailwind, Vitest, zod schemas in `lib/validate.ts`, environment validation in `lib/env.ts`.
- **No accounts:** no login, users table, sessions, roles, tenancy or admin pages. Every todo belongs to the one person using the machine.
- **Local only:** hosting is undecided and there is no deployment config, CI, pre-commit hook, logger, analytics, feature flags, email, uploads, realtime or public API. The health route stays.
- **Rendering:** the product lives under `app/(app)` in a shared client shell and is not indexed.
- **Mutations:** server actions only, followed by `router.refresh()`.
- **Soft delete:** domain tables carry `deleted_at`, reads go through `withLive()` from `lib/soft-delete.ts`, and a purge job hard-deletes rows after 30 days.
- **Design:** plain HTML and Tailwind with no component kit, semantic colour tokens in `app/globals.css` for light and dark, `next-themes` following the system, system font stack, desktop only with a 1024px minimum width, best-effort accessibility through lint.
- **Language:** one language, inline strings, dates and numbers formatted with `Intl`.
- **Testing:** Vitest unit tests only, no browser tests.
- **Enforcement:** a Stop hook runs `npm run check` and refuses to end the turn while it fails.

## Build this first

1. **Schema and migration.** Add a `todos` table in the Drizzle schema with `id`, `title` (required), `notes` (optional), `due_on` (optional date), `completed_at` (nullable), `created_at`, `updated_at` and `deleted_at`. Generate the migration and apply it to the local SQLite file. Verify: `npm run check:migrations` and `npm run check:soft-delete` pass.

2. **Input schemas.** In `lib/validate.ts`, add zod schemas for creating a todo (trimmed title of 1 to 200 characters, optional notes, optional due date), updating one, and for the id-only actions (complete, reopen, delete, restore). Verify: unit tests cover an empty title, an over-long title, a malformed date and a valid input.

3. **Data layer.** Add a small module, for example `lib/todos.ts`, with `listOpen`, `listCompleted`, `listDeleted`, `create`, `update`, `setCompleted`, `softDelete` and `restore`. The reads of open and completed todos go through `withLive()`; `softDelete` sets `deleted_at` and never removes a row. Keep ordering logic (open todos by due date, then by creation time, with undated ones last) in a pure function. Verify: unit tests against a temporary SQLite database show that a deleted todo disappears from the open and completed lists, appears in the deleted list, and returns after `restore`.

4. **Server actions.** Add server actions for create, update, complete, reopen, delete and restore. Each parses its input with the schemas from step 2 before touching the database and returns a typed result with a plain error message on failure. Verify: unit tests show that invalid input is refused without a write and that no error result contains SQL or a stack trace.

5. **Todo list screen.** Build the main screen under `app/(app)`: an add form at the top (title, with optional due date), the open todos below it, and a collapsible section of completed todos. Each row has a checkbox to complete or reopen, the title, the due date formatted with `Intl.DateTimeFormat`, and edit and delete controls. Overdue todos are visibly marked. Call `router.refresh()` after each mutation. Verify: with `npm run dev`, add a todo, complete it, reopen it and reload the page; the state persists.

6. **Edit, delete and restore.** Make title, notes and due date editable inline in the row, saved with Enter or a save button and cancelled with Escape. Add a "Recently deleted" view that lists soft-deleted todos with the date each will be permanently removed and a restore button. Verify: delete a todo, find it in the view, restore it, and see it back in the open list.

7. **Purge job.** Implement the purge as a function that hard-deletes todos whose `deleted_at` is more than 30 days old, taking the current time as a parameter. Expose it as an npm script, and run it once when the server starts so a laptop app with no scheduler still cleans up. This is the only place a hard delete happens. Verify: unit tests show a todo deleted 31 days ago is removed and one deleted 29 days ago is kept.

8. **Theme, keyboard and width.** Style every element with the semantic tokens so the screen reads correctly in light and dark, following the system setting. Every control must be reachable and operable by keyboard, with labels on inputs and accessible names on icon-only buttons. Below 1024px, show a short notice that the app is designed for desktop widths. Verify: `npm run check:tokens` and `npm run check:lint` pass, and switching the system appearance changes the theme without a reload flash.

9. **README section.** Add a short "Running it" section: how to install, apply the migration, start the app and run the purge script, and where the SQLite file lives. Verify: following those steps from a clean checkout yields a working app.

## Do not

- Add a login, a users table, sessions or any per-user storage.
- Add route handlers for todo operations, a REST or JSON API, or versioned endpoints; use server actions.
- Add polling, sockets or server-sent events.
- Hard-delete a todo outside the purge job, or read todos without `withLive()` except in the "Recently deleted" view and the purge job.
- Add a component kit, a web font, Storybook, or raw colour values and arbitrary Tailwind values in class names.
- Add deployment config, CI workflows, pre-commit hooks, analytics, feature flags, email, uploads, a logger or an i18n library.
- Add browser tests, or put logic in components where unit tests cannot reach it.
- Add a dependency without recording why in `DECISIONS.md`.
- Weaken, skip or edit a check, a hook or `.claude/settings.json`. If a decision is in the way, use the `revisit-decision` skill.

## Done when

- `npm run check` passes in full, with no check weakened, skipped or suppressed to get there.
- A todo can be added, edited, completed, reopened, deleted and restored from the UI, and every one of those states survives a server restart.
- A deleted todo is absent from the open and completed lists, present in "Recently deleted", and removed for good by the purge once 30 days have passed, as the unit tests prove.
- The screen is usable by keyboard alone and renders correctly in both light and dark.
- The steps in the README's "Running it" section work from a clean checkout.
