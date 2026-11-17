# Build prompt for recipe-community

Before anything else, read `CLAUDE.md` and `DECISIONS.md` in this repository. They record decisions
that were made deliberately. If a step below seems to require deviating from one, stop and ask
(the `revisit-decision` skill is the way to change one) instead of working around it. Hooks in
`.claude/settings.json` will refuse some deviations outright. Run `npm run check` before declaring any step done.

## Goal

Build the first working version of a community site where home cooks publish recipes with photos, and other signed-in people save and rate them. Public recipe pages must be server-rendered and indexable, and everything must fit the decisions already recorded for this repository.

## What exists already

The scaffold is generated and its decisions are final. Read `CLAUDE.md` and `DECISIONS.md` before writing code and follow the rules there. In summary:

- **Product:** free, with a single free plan in the plans file read through the entitlements module, and no Stripe. Signup is open. PostHog analytics runs behind a consent banner. GDPR applies, so account export and deletion endpoints exist. Email goes through Resend and is logged in development.
- **Accounts:** sign-in is by email magic link through Better Auth, with no passwords. Each person has their own account and there are no teams. Permissions are an `is_admin` flag checked through `authorize()`.
- **Administration:** `app/(admin)` has a server-side gate and a users list. Moderation is a report-and-review queue with a hidden flag and a ban that revokes sessions. Deletes are soft, with a 30-day window. There is no audit log, impersonation or bulk export.
- **Design:** shadcn/ui primitives live in `components/ui`. Colours come from semantic tokens and follow the system light or dark scheme. One typeface loads through `next/font`. The targets are WCAG AA and mobile-first layouts.
- **Engineering:** public routes are server components in `app/(public)`. The database is Postgres through Drizzle, with committed migrations. Uploads go to S3-compatible storage through signed URLs. The interface is multi-language through next-intl with locale-prefixed routes. Mutations are server actions; there is no public API and no realtime.
- **Operations:** hosting is Vercel, serverless. GitHub Actions runs `npm run check`. Migrations are applied manually. Logging is structured pino logs. Tests are Vitest unit tests only, so there are no browser tests.

## Build this first

1. **Finish the i18n wiring and replace the starter page.**
   - Wrap `next.config.ts` with `createNextIntlPlugin` and add the locale middleware as described in `i18n/request.ts`.
   - Rewrite the starter `app/page.tsx` so every string comes from `messages/<locale>.json`.
   - Use the locales the scaffold already configures.
   - *Verify:* `check:lint` passes with no literal-string findings, and the home page renders under a locale prefix.

2. **Add the domain schema.**
   - `recipes` holds title, description, ingredients, steps, servings, total time, photo key and hidden flag.
   - `recipe_saves` holds one row per user and recipe.
   - `recipe_ratings` holds one row per user and recipe, with an integer rating from 1 to 5.
   - Each table has `user_id` and `deleted_at`, and the saves and ratings tables have unique constraints on user and recipe.
   - Reuse the scaffold's reports table for reports against recipes.
   - Generate the migration with `npm run db:generate` in the same commit.
   - List every new table in `lib/account-deletion.ts`.
   - *Verify:* `check:migrations`, `check:soft-delete`, `check:tenancy` and `check:privacy` pass.

3. **Add publish, edit and delete for recipes.**
   - Write server actions that parse input with zod schemas from `lib/validate.ts`, call `authorize()` first, and scope writes to the session user.
   - Add a "recipes per cook" limit to the free plan and enforce it through the entitlements module.
   - Delete sets `deleted_at`.
   - Put the signed-in "new recipe", "edit recipe" and "my recipes" pages outside `app/(public)`.
   - *Verify:* unit tests show that a non-owner cannot edit or delete, an over-limit publish is refused, and a deleted recipe disappears from reads.

4. **Add recipe photos.**
   - Allow one image per recipe, uploaded by signed URL through `lib/storage.ts`.
   - Validate type and size with `lib/upload-policy.ts` before issuing the URL.
   - Require alt text or derive it from the recipe title.
   - *Verify:* a unit test rejects a disallowed type and an oversized file, and `check:uploads` passes.

5. **Add the public pages under `app/(public)`.**
   - Build a recipe index (newest first, paginated), a recipe detail page and a cook profile page listing that cook's recipes.
   - Keep them all server components.
   - Read through the moderation helper and `withLive()`, so hidden and deleted recipes never appear.
   - Export `generateMetadata` on each entity page and add it to `app/sitemap.ts`.
   - *Verify:* `check:ssr` passes, and the recipe title, ingredients and steps are present in the server-rendered HTML.

6. **Add save and rate.**
   - Write server actions to save, unsave, and set or change a rating. A cook cannot rate their own recipe.
   - Show the average rating and rating count on the index and detail pages.
   - Add a signed-in "saved recipes" page.
   - Make the save and rate controls small client leaf components that call `router.refresh()` after the mutation.
   - *Verify:* unit tests cover the one-rating-per-user upsert, the 1 to 5 bounds, the self-rating refusal, the average calculation, and that signed-out calls are refused.

7. **Add moderation for recipes.**
   - Put a report control on the recipe detail page that calls `report()` with a reason chosen from an enum.
   - Add an admin queue page in `app/(admin)` that lists open reports and lets an admin hide or restore a recipe and ban its author.
   - *Verify:* unit tests show that a hidden recipe is excluded from public queries, a non-admin cannot hide or ban, and a ban revokes the user's sessions.

8. **Add analytics and complete the privacy work.**
   - Declare `recipe_published`, `recipe_saved`, `recipe_rated` and `recipe_reported` in `lib/analytics-events.ts`, with ids and enums only.
   - Send them through `track()`, and only after consent.
   - Make account export include the person's recipes, saves and ratings.
   - Make account deletion remove them, including stored photos.
   - *Verify:* `check:privacy` passes, with a test that deletion leaves no rows for that user in the three new tables.

9. **Do a mobile and accessibility pass.**
   - Check every new page at 375px for horizontal scroll, keyboard reachability, visible focus and labelled form fields.
   - Compose `components/ui` primitives and use token colours only.
   - *Verify:* `check:lint` (including jsx-a11y) and `check:tokens` pass, and you have checked each page by hand in both colour schemes.

If the ownership-scoping rule cannot express a public read of other cooks' recipes, stop and use the `revisit-decision` skill. Do not bypass the helper.

## Do not

- Do not add payments, paid plans, Stripe or trial logic.
- Do not add passwords, social login, teams, organisations or roles beyond the admin flag.
- Do not add comments, follows, feeds, notifications or anything realtime, and do not add polling or sockets.
- Do not add a public API or route handlers for recipe mutations.
- Do not add Playwright, browser tests or Storybook; keep logic in plain modules that Vitest can test.
- Do not add feature flags, an audit log, impersonation or bulk export.
- Do not add `"use client"` to any page or layout in `app/(public)`.
- Do not write uploads to the filesystem or `public/`.
- Do not hard-delete rows outside the purge route, and do not add background workers.
- Do not put recipe titles, search text, emails or other free text in analytics properties.
- Do not invent a data retention period; it is undecided and is the owner's to set.
- Do not apply migrations on deploy. Say in the pull request description that `npm run db:migrate` must be run.
- Do not add a dependency without recording why in `DECISIONS.md`.
- Do not weaken a check, hook or setting to get past a failure.

## Done when

- `npm run check` passes in full, with no check skipped, weakened or removed.
- Each of these has at least one unit test: recipe ownership, the publish limit, rating rules, exclusion of hidden and deleted recipes, upload rejection and account deletion.
- With email logged to the console, this flow works locally:
  1. A new person signs up by magic link, publishes a recipe with a photo, and sees it on the public index and on its own page.
  2. A second account saves, rates and reports that recipe.
  3. An admin hides it from the queue, and it disappears from the public pages.
- The recipe index, recipe detail and cook profile pages show their main content with JavaScript disabled, and appear in the sitemap.
- Every string on the new pages comes from the message files for each configured locale.
- Your final message lists anything you could not verify, the migration to run, and any open notes from `DECISIONS.md` that still need the owner. These include the retention period and branch protection.
