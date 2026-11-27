# Build prompt for recipe-community

Before anything else, read `CLAUDE.md` and `DECISIONS.md` in this repository. They record decisions
that were made deliberately. If a step below seems to require deviating from one, stop and ask
(the `revisit-decision` skill is the way to change one) instead of working around it. Hooks in
`.claude/settings.json` will refuse some deviations outright. Run `npm run check` before declaring any step done.

## Goal

Build the first usable version of a community site where home cooks publish recipes with photos, and other signed-in members save and rate them. Anyone can read recipes without an account on server-rendered, indexable pages, and an admin can review reported recipes.

## What exists already

The scaffold is generated and its decisions are recorded in `DECISIONS.md`. Read it and `CLAUDE.md` before writing code; the rules there apply to every step and are not repeated here.

- **Stack:** Next.js on Vercel (serverless only), with Drizzle over Postgres (local via docker compose). Migrations are committed and applied by a person with `npm run db:migrate`.
- **Accounts:** Signup is open and sign-in is by magic link (Better Auth), sent through Resend via `lib/email.ts`. Each person has their own account, with no teams. `users` has an `is_admin` flag and `authorize()` in `lib/authz.ts` is the single permission check.
- **Pricing:** The product is free, with no Stripe. A plans file with one free plan exists, and limits are read through `lib/billing/entitlements.ts`.
- **Public pages:** Routes live in `app/(public)` as server components. A hook blocks `"use client"` there and `check:ssr` verifies them.
- **Languages:** The interface is multi-language, using next-intl with locale-prefixed routes and `messages/<locale>.json`. The scaffolded English screens are lint-exempt in `config/eslint/i18next.mjs`. The next-intl plugin and locale middleware are not wired yet (see `i18n/request.ts`).
- **Uploads:** S3-compatible storage sits behind `lib/storage.ts`, with signed URLs and a type and size policy in `lib/upload-policy.ts`.
- **Moderation:** The report-and-review pieces exist: a `reports` table, a `report()` action, a hidden flag, the helper in `lib/moderation.ts`, and a ban that revokes sessions. The `app/(admin)` group is gated in its layout, noindex, and has a users list.
- **Deletion:** Deletes are soft, with a 30-day window, using `deleted_at`, `withLive()` and a purge route. No scheduler calls the purge route yet.
- **Privacy and analytics:** GDPR applies, so there is a consent banner plus account export and deletion endpoints, with `lib/account-deletion.ts` listing the personal-data tables. PostHog sits behind `track()`, with events typed in `lib/analytics-events.ts`.
- **Design:** UI uses shadcn/ui primitives in `components/ui`, with light and dark themes from semantic tokens and one typeface via `next/font`. WCAG AA is enforced by lint, and layout is mobile-first.
- **Quality:** Tests are Vitest unit tests only. GitHub Actions runs `npm run check`, logs are structured pino, and the Stop hook warns on a failing check.
- **Not present by decision:** There are no feature flags, audit log, impersonation, bulk exports, realtime, public API, Storybook, preview deploys, pre-commit hooks or browser tests.

## Build this first

1. **Wire locale routing.**
   - Wrap `next.config.ts` with `createNextIntlPlugin` and add the locale middleware as described in `i18n/request.ts`, composing it with the existing security headers in `middleware.ts` without loosening them.
   - Add message keys for all new UI to every configured locale.
   - *Verify:* a unit test asserts every locale file has the same key set, and `check:lint` passes with no new exemptions.

2. **Add the domain schema.**
   - In `db/schema`, add `recipes` with `user_id`, a unique `slug`, `title`, `description`, `ingredients`, `steps`, optional `photo_key`, `status` (`draft` or `published`), the hidden flag, `deleted_at` and timestamps.
   - Add `recipe_saves` and `recipe_ratings` with `user_id`, `recipe_id`, `deleted_at` and timestamps. Ratings also carry an integer `score` from 1 to 5. Allow one live row per user and recipe in each table.
   - Generate the migration with `npm run db:generate` in the same commit.
   - Register all three tables in `lib/account-deletion.ts` and include them in the account export.
   - *Verify:* `check:migrations` and `check:soft-delete` pass, and `tests/privacy` proves that deleting an account removes that user's recipes, saves and ratings.

3. **Recipe authoring.**
   - Add server actions to create, edit, publish, unpublish and delete a recipe. Each parses input with a zod schema from `lib/validate.ts`, calls `authorize()` first and scopes by owner through `withOwner()`. Delete sets `deleted_at`.
   - Put any cap, such as recipes per account, in the plans file and read it through the entitlements module.
   - Build the signed-in "new recipe", "edit recipe" and "my recipes" screens from `components/ui` primitives.
   - *Verify:* `tests/authz` and `tests/tenancy` show a member cannot edit or delete another member's recipe, `tests/billing` shows an over-limit create is refused, and invalid input is rejected.

4. **Recipe photo upload.**
   - Add one photo per recipe: the server validates type and size with `lib/upload-policy.ts`, issues a signed URL from `lib/storage.ts`, and stores the object key on the recipe once the owner confirms the upload.
   - Require alt text for the image, defaulting to the recipe title.
   - *Verify:* `tests/uploads` rejects a disallowed type and an oversized file, and refuses to attach a key to a recipe the caller does not own.

5. **Public browsing.**
   - Under `app/(public)`, add a recipe list (newest first, paginated by query param) and a recipe detail page at `/[locale]/recipes/[slug]`. The detail page shows ingredients, steps, photo, author display name, average rating and rating count.
   - Reads return only recipes that are published, not hidden and not deleted, through `withLive()` and the `lib/moderation.ts` helper.
   - These reads cross owners. Use the read path `lib/tenant.ts` provides for public content. If it has none, use the `revisit-decision` skill to add a named, tested one there instead of bypassing `withOwner()` in a page.
   - The detail page exports `generateMetadata` and published recipes are listed in `app/sitemap.ts`.
   - *Verify:* `check:ssr` passes, and unit tests on the query functions show draft, hidden and soft-deleted recipes never appear in the list, the detail page or the sitemap.

6. **Save and rate.**
   - Add server actions `saveRecipe`, `unsaveRecipe` and `rateRecipe` for signed-in members, plus a "saved recipes" page.
   - Unsaving sets `deleted_at` and saving again restores the row. Rating again updates the existing score. A member cannot rate their own recipe.
   - Signed-out visitors see the controls as links to sign-in. Interactive controls are leaf client components that call `router.refresh()` after the mutation.
   - *Verify:* unit tests cover save, unsave and re-save, the single rating per member, the own-recipe refusal, the 1 to 5 bound, and that the average ignores deleted ratings and deleted recipes.

7. **Reporting and the moderation queue.**
   - Add a "report this recipe" control on the detail page that calls the existing `report()` action with a reason enum.
   - Add an admin queue page under `app/(admin)` listing open reports, with actions to dismiss, hide the recipe, or ban the author.
   - *Verify:* unit tests show a hidden recipe disappears from public queries, a non-admin is refused every queue action by `authorize()`, and a ban revokes the user's sessions.

8. **Analytics events.**
   - Declare `recipe_published`, `recipe_saved`, `recipe_rated` and `recipe_reported` in `lib/analytics-events.ts`, with only ids and enums as properties, and send them through `track()` from the relevant actions.
   - *Verify:* types reject a free-text property, and a unit test shows nothing is sent without consent.

## Do not

- Do not add `"use client"` to any page or layout under `app/(public)`, and do not fetch recipe content on the client.
- Do not add passwords, social login, teams, roles beyond the admin flag, or any Stripe or paid-plan code.
- Do not add Playwright, axe browser tests or any `*.spec.ts` browser test; keep logic in functions that Vitest can test.
- Do not add a public API or REST route handlers for recipes, saves or ratings; mutations are server actions.
- Do not add polling, sockets, live rating updates, background workers or in-memory caches across requests.
- Do not hard delete recipes, saves or ratings outside the purge route, and do not add a scheduler for the purge route.
- Do not write photos to the filesystem or `public/`, and do not accept an upload without the server-side policy check.
- Do not put titles, recipe text, emails or names in analytics properties, and do not load analytics before consent.
- Do not add an audit log, feature flags, impersonation, bulk export, Storybook or pre-commit hooks.
- Do not put string literals in new JSX, raw colour values in components, or new lint exemptions in the config.
- Do not run migrations as part of build or deploy; state in the pull request that `npm run db:migrate` is needed.
- Do not edit hooks, `.claude/settings.json` or any `check:*` script to get a step through.

## Done when

- `npm run check` exits clean with every check green, including the new tests under `tests/authz`, `tests/tenancy`, `tests/privacy`, `tests/soft-delete`, `tests/uploads` and `tests/billing`. The Stop hook only warns, so run the check yourself and treat any failure as unfinished work.
- With local Postgres up and migrations applied, the full member flow works by hand. A member can sign in by magic link (logged in dev), publish a recipe with a photo, and see it on the public list and detail page in each configured locale. A second member can save, rate and report it.
- An admin can hide the reported recipe from the queue, and it then disappears from the public pages and the sitemap.
- The committed migration matches the schema, and the pull request description says the migration must be applied manually before deploy.
- Any new dependency, and any decision changed through `revisit-decision`, is recorded in `DECISIONS.md`.
