# Build prompt for recipe-community

Before anything else, read `CLAUDE.md` and `DECISIONS.md` in this repository. They record decisions
that were made deliberately. If a step below seems to require deviating from one, stop and ask
(the `revisit-decision` skill is the way to change one) instead of working around it. Hooks in
`.claude/settings.json` will refuse some deviations outright. Run `npm run check` before declaring any step done.

## Goal

Build the first usable version of a community recipe site: a signed-in home cook can write a recipe with a photo and publish it, anyone can find and read it on an indexable public page, and other signed-in cooks can save it and rate it from 1 to 5. Build on the existing scaffold and its recorded decisions, without re-opening any of them.

## What exists already

The scaffold is generated and passes its own checks. Read `CLAUDE.md` and `DECISIONS.md` before writing code: the rules are in the first, the reasons in the second. In short:

- **Product**: public audience, open signup, free with a single plan in the plans file; limits are read through `lib/billing/entitlements.ts`. There is no Stripe.
- **Accounts**: Better Auth with email magic links, sent through Resend via `lib/email.ts` (logged, not sent, in development). Each person has their own account; there are no teams. Permissions are an `is_admin` flag behind `authorize()` in `lib/authz.ts`.
- **Data**: Drizzle over Postgres (docker compose locally), with committed migrations that a person applies using `npm run db:migrate`.
    - Domain tables carry `user_id` and `deleted_at`.
    - Owner-scoped access goes through `withOwner()`.
    - Cross-owner reads go only through `withPublic()` on tables with `is_public`.
    - Live rows are read through `withLive()`.
- **Public site**: server-rendered routes under `app/(public)`; a hook blocks `"use client"` there. The site uses next-intl with locale-prefixed routes and messages in `messages/<locale>.json`.
- **Uploads**: S3-compatible storage behind `lib/storage.ts`, with signed URLs and server-side type and size validation in `lib/upload-policy.ts`.
- **Moderation and admin**: there is a reports table, a `report()` action, a hidden-row helper in `lib/moderation.ts` and a ban that revokes sessions. The `app/(admin)` group is gated in its layout and has a users list.
- **Privacy and analytics**: a consent banner gates PostHog. Typed events live in `lib/analytics-events.ts`, and account export and deletion are driven by `lib/account-deletion.ts`.
- **Design**: shadcn/ui primitives in `components/ui`, semantic colour tokens for light and dark, one `next/font` typeface, WCAG AA, mobile-first.
- **Operations**: Vercel (serverless), GitHub Actions running `npm run check`, pino logs through `lib/log.ts`, and Vitest only. The Stop hook runs the checks and warns.

## Build this first

1. **Finish the i18n wiring.**
    - Wrap `next.config.ts` with `createNextIntlPlugin` and add the locale middleware as described in `i18n/request.ts`. Keep the existing security headers and auth rate limiter in `middleware.ts` intact.
    - *Verify*: the starter page is served under a locale prefix, and `check:lint` and `check:types` pass.

2. **Add the domain schema and one migration.**
    - `recipes` has `user_id`, a unique `slug`, title, description, ingredients and steps as ordered JSON lists, servings, total minutes, a photo storage key, `is_public` (false means draft), the hidden flag and `deleted_at`.
    - `saves` has `user_id`, `recipe_id` and `deleted_at`, and is unique per user and recipe.
    - `ratings` has `user_id`, `recipe_id`, `score` (1 to 5), `is_public` and `deleted_at`, and is unique per user and recipe. Ratings carry `is_public` so averages can be read across owners through `withPublic()`. Do not denormalise an average onto the recipe row, because that would be a write to another owner's row.
    - Generate the migration with `npm run db:generate`.
    - *Verify*: `check:migrations` and `check:soft-delete` pass.

3. **Write the recipe server actions**: create, update, publish, unpublish and delete.
    - Each action parses input with a zod schema from `lib/validate.ts`, calls `authorize()` first, and goes through `withOwner()`. Delete sets `deleted_at`.
    - Add a `maxRecipes` limit to the free plan in the plans file and enforce it in create through the entitlements module.
    - *Verify* with unit tests showing that:
        - a user cannot update, publish or delete another user's recipe (`tests/tenancy`, `tests/authz`);
        - creating beyond the limit is refused (`tests/billing`);
        - a deleted recipe disappears from reads.

4. **Add recipe photo upload.**
    - A server action issues a signed upload URL after `lib/upload-policy.ts` accepts the type and size (JPEG, PNG and WebP only, with the size cap in the policy file). The storage key is saved on the owner's recipe.
    - *Verify*: tests in `tests/uploads` show that a disallowed type and an oversized file are rejected, and that a key cannot be attached to someone else's recipe.

5. **Build the signed-in authoring pages**, outside `app/(public)`.
    - Build a "My recipes" list showing drafts and published recipes, and a recipe editor with an ingredients list, a steps list, photo upload, and publish and unpublish controls.
    - Compose the pages from `components/ui` primitives, put every string in next-intl messages, and call `router.refresh()` after mutations.
    - Keep form logic (ingredient and step list handling, slug generation) in plain modules with unit tests.
    - *Verify*: a signed-in user can create a draft, edit it and publish it locally. `check:lint` passes with no new entries in `config/eslint/i18next.mjs`.

6. **Build the public pages** under `app/(public)`, as server components.
    - The browse page lists published recipes newest first, with pagination, photo, title, author name, average rating and rating count.
    - The recipe detail page at `/[locale]/recipes/[slug]` shows the full recipe and its rating summary.
    - All reads go through `withPublic()` combined with `withLive()` and the moderation helper, so drafts, deleted rows and hidden rows never appear.
    - The detail page exports `generateMetadata` and is listed in `app/sitemap.ts`. Every photo has alt text.
    - *Verify*: `check:ssr` passes, and a unit test of the query module proves that draft, soft-deleted and hidden recipes are excluded from the list, the detail page and the sitemap.

7. **Add save and rate.**
    - Server actions `saveRecipe`, `unsaveRecipe` and `rateRecipe` (an upsert of one score per user per recipe) work only on published, visible recipes. A cook cannot rate their own recipe.
    - Render the controls as small client leaf components imported into the server-rendered detail page. Signed-out visitors see a sign-in link instead.
    - Add a signed-in "Saved recipes" page read through `withOwner()`.
    - *Verify* with unit tests showing that:
        - rating twice updates rather than duplicates;
        - scores outside 1 to 5 are rejected;
        - self-rating is refused;
        - the average and count are correct;
        - one user's saves are never visible to another.

8. **Wire moderation to recipes.**
    - Add a "Report" control on the recipe detail page that calls the existing `report()` action with a reason enum.
    - Add an admin queue page under `app/(admin)` that lists open reports and lets an admin hide or restore the recipe, dismiss the report, or ban the author.
    - *Verify* with unit tests showing that:
        - a non-admin is refused by the hide and ban actions;
        - a hidden recipe disappears from public queries;
        - banning revokes the author's sessions.

9. **Close the privacy and analytics loop.**
    - Register `recipes`, `saves`, `ratings` and reports filed by the user in `lib/account-deletion.ts`, and include them in the account export.
    - Declare `recipe_published`, `recipe_saved`, `recipe_rated` and `recipe_reported` in `lib/analytics-events.ts`, with ids and enums only, sent through `track()`.
    - *Verify*: a test in `tests/privacy` shows that deleting an account removes that user's rows from all four tables, and `check:types` rejects an event with an undeclared property.

## Do not

- Do not add `"use client"` to any page or layout in `app/(public)`, or fetch public content on the client.
- Do not add Playwright, browser tests or Storybook; testing is Vitest only.
- Do not add Stripe, paid plans, trials, or limits hardcoded outside the plans file.
- Do not add organisations, teams, or roles beyond the admin flag.
- Do not add a public API or `/api` route handlers for mutations; use server actions.
- Do not add polling, sockets, live rating updates, background workers or in-memory state.
- Do not add feature flags, an audit log, bulk exports or impersonation.
- Do not hard-delete rows outside the purge route, or query domain tables without the scope helpers.
- Do not store photos in the repo, `public/` or the filesystem.
- Do not put titles, names, emails or any free text in analytics properties, or load analytics before consent.
- Do not hardcode user-facing strings in JSX, use raw colour values, or load fonts from a link tag.
- Do not add password or social sign-in, or send email outside `send()` in `lib/email.ts`.
- Do not run migrations on deploy, edit an applied migration, or weaken any check, hook or settings entry.
- Do not decide the data retention period; it is an open note for the owner in `DECISIONS.md`.

## Done when

- `npm run check` exits clean, with every `check:*` script passing, including the new tests from steps 2 to 9. A Stop hook warning means the work is not finished; treat its output as the next task.
- Each step's verification holds.
- Locally, the whole path works with a second account: sign in by magic link (read from the dev log), create a recipe with a photo, publish it, find it on the browse page, save it, rate it, report it and hide it from the admin queue.
- The schema change is one generated, committed migration, and the pull request description says it must be applied with `npm run db:migrate` before deploy.
- Any dependency added is recorded with its reason in `DECISIONS.md`, and no recorded decision was changed except through the `revisit-decision` skill.
