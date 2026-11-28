# Build prompt for recipe-community

Before anything else, read `CLAUDE.md` and `DECISIONS.md` in this repository. They record decisions
that were made deliberately. If a step below seems to require deviating from one, stop and ask
(the `revisit-decision` skill is the way to change one) instead of working around it. Hooks in
`.claude/settings.json` will refuse some deviations outright. Run `npm run check` before declaring any step done.

## Goal

Build the first working version of a community site where home cooks publish recipes with photos, and other signed-in people save them and rate them. Anyone, including search engines, can read published recipes without an account; publishing, saving, rating and reporting require one.

## What exists already

The scaffold is generated and passes its own checks. Read `CLAUDE.md` and `DECISIONS.md` before writing code; the rules there apply to every step below and are not repeated here.

- **Product:** public audience, open signup, free. There is no Stripe, but there is a plans file with one free plan, and limits are read through `lib/billing/entitlements.ts`.
- **Accounts:** Better Auth with email magic links, sent through Resend via `lib/email.ts` (logged in development). Each person has their own account; there are no teams.
- **Permissions:** an `is_admin` flag on users and `authorize()` in `lib/authz.ts`.
- **Data:** Drizzle over Postgres (local via docker compose), with committed migrations.
  - Domain tables carry `user_id` and `deleted_at`.
  - The helpers are `withOwner()`, `withPublic()` (for tables with `is_public`) and `withLive()`.
  - Soft-deleted rows are kept for 30 days and removed by a purge route.
- **Content safety:** report-and-review moderation, with a reports table, a `report()` action, a hidden flag, the helper in `lib/moderation.ts`, and a ban that revokes sessions. The built-in admin area under `app/(admin)` has a users list.
- **Uploads:** S3-compatible storage behind `lib/storage.ts`, using signed URLs, with the policy in `lib/upload-policy.ts`.
- **Public pages:** server-rendered under `app/(public)`. A hook refuses `"use client"` there, and `check:ssr` verifies the routes.
- **Languages:** next-intl with locale-prefixed routes and `messages/<locale>.json`. The wiring is not finished (see step 1), and the scaffolded English screens are exempt from the literal-string lint rule by path.
- **UI:** shadcn/ui primitives in `components/ui`, light and dark themes from semantic tokens, one typeface through `next/font`, WCAG AA, mobile-first.
- **Privacy and analytics:** GDPR applies. There is a consent banner, account export and deletion endpoints, and `lib/account-deletion.ts`. PostHog sits behind `lib/analytics.ts`, with typed events in `lib/analytics-events.ts`.
- **Operations:**
  - Hosting is Vercel, serverless.
  - GitHub Actions runs `npm run check`.
  - Logging is pino.
  - Dependabot is on.
  - Migrations are applied manually by a person.
  - The Stop hook runs `npm run check:fast` and warns.
- **Testing:** Vitest only. There are no browser tests, so the accessibility, responsive, no-JavaScript, auth-redirect and admin-gate behaviours have no automated browser check.
- **Not present, by decision:** audit log, impersonation, bulk exports, feature flags, realtime, public API, Storybook, preview deploys, pre-commit hooks.

## Build this first

1. **Finish the i18n wiring.**
   - Wrap `next.config.ts` with `createNextIntlPlugin` and add the locale middleware as described in `i18n/request.ts`. Keep the existing security headers and auth rate limiter in `middleware.ts` intact.
   - Use the locales already configured in the scaffold; do not invent a locale list.
   - *Verify:* `check:types` and `check:lint` pass, and the starter page resolves under a locale prefix.

2. **Add the domain schema and its migration.** In `db/schema`, add three tables, each with `user_id` and `deleted_at`:
   - `recipes`: title, description, ingredients, steps, servings, total time, photo storage key, `is_public` (false is a draft, true is published), and the hidden flag.
   - `saves`: the saver's `user_id` and the recipe id.
   - `ratings`: the rater's `user_id`, the recipe id, an integer score from 1 to 5, and `is_public`.

   Then:
   - Make sure the existing reports table can reference a recipe.
   - Generate the migration with `npm run db:generate` in the same commit.
   - Register every new table in `lib/account-deletion.ts`, in the account export and in the purge route.
   - *Verify:* `check:migrations`, `check:soft-delete`, `check:tenancy` and `check:privacy` pass. The privacy test must be extended to prove that deleting an account removes that user's recipes, saves and ratings.

3. **Recipe authoring.**
   - Write server actions to create, edit, publish, unpublish and delete a recipe. Each one parses input with a zod schema from `lib/validate.ts`, calls `authorize()` and writes through `withOwner()`.
   - Add a recipes-per-account limit to the free plan in the plans file and enforce it through the entitlements module.
   - Build the signed-in pages: "My recipes" (drafts and published) and the recipe editor.
   - *Verify with unit tests:* a non-owner cannot edit or delete; an over-limit create is refused; delete sets `deleted_at` and the recipe disappears from `withLive()` reads.

4. **Recipe photo upload.**
   - Give each recipe one photo, uploaded by signed URL through `lib/storage.ts`.
   - Restrict it to image types and a size cap in `lib/upload-policy.ts`, validated on the server before the URL is issued.
   - Require alt text in the editor.
   - *Verify:* `check:uploads` passes, with a test that a non-image type and an oversized file are refused.

5. **Public browsing.**
   - Under `app/(public)`, build a recipe index (newest published first, paginated by links) and a recipe detail page. The detail page shows the photo, ingredients, steps, author display name, average rating and rating count.
   - Read through `withPublic()` together with the moderation helper and `withLive()`.
   - Have the detail page export `generateMetadata`, and list published recipes in `app/sitemap.ts`.
   - *Verify:* `check:ssr` passes with the new routes. A unit test on the query module proves that drafts, hidden recipes and soft-deleted recipes never appear in the index, the detail page or the sitemap.

6. **Save and rate.**
   - Add save/unsave and rate as server actions, triggered from leaf client components on the detail page. Call `router.refresh()` afterwards.
   - Keep one live save and one rating per person per recipe. Rating again updates the existing row, and a cook cannot rate their own recipe.
   - Compute the average from the `ratings` table through `withPublic()`. Do not denormalise it onto the recipe row, because that would be a write to another owner's row.
   - Add a private "Saved recipes" page that reads through `withOwner()`.
   - *Verify with unit tests:* a score outside 1 to 5 is rejected; a self-rating is refused; a second rating replaces the first; save, unsave, save again leaves exactly one live save; one user cannot read another's saves.

7. **Report and moderate.**
   - Add a "Report" control on the recipe detail page that calls the existing `report()` action with a reason enum.
   - Add a queue page under `app/(admin)` listing open reports, with actions to dismiss, hide the recipe, or ban the author.
   - *Verify with unit tests:* a hidden recipe drops out of public queries; a non-admin calling the hide or ban actions is refused (`check:authz`); a ban revokes the user's sessions.

8. **Analytics and text.**
   - Declare `recipe_published`, `recipe_saved`, `recipe_rated` and `recipe_reported` in `lib/analytics-events.ts`, with ids and enums only, and send them through `track()` so they stay behind consent.
   - Put every string on the new screens in the messages file for each configured locale.
   - *Verify:* `check:lint` passes with no new path exemptions in `config/eslint/i18next.mjs`, and `check:client-bundle` passes.

## Do not

- Do not add payments, paid plans, trials or Stripe. Do not hardcode the recipe limit outside the plans file.
- Do not add passwords, social login, teams or organisations, or a role beyond the admin flag.
- Do not add `"use client"` to any page or layout under `app/(public)`. Do not fetch recipe content on the client.
- Do not add a public or versioned API, or route handlers for recipe mutations.
- Do not add realtime features: no sockets, no polling for live rating counts or new recipes.
- Do not add Playwright, browser tests, Storybook, feature flags, an audit log, impersonation, bulk export, preview deploys or pre-commit hooks.
- Do not store photos in the repo, `public/` or the database.
- Do not hard-delete recipes, saves or ratings outside the purge route.
- Do not put recipe titles, search text, emails or names in analytics properties.
- Do not apply migrations to any deployed database, and do not add a migrate-on-deploy step. A person runs `npm run db:migrate`.
- Do not add background workers or in-memory caches.
- Do not invent a data retention period; it is still undecided in `DECISIONS.md`.
- Do not add a dependency without recording why in `DECISIONS.md`. Do not change a decision except through the `revisit-decision` skill.

## Done when

- `npm run check` passes in full. The Stop hook's `check:fast` is not enough, because the slow checks must pass too. No check, hook or lint rule may be weakened, skipped or exempted to get there.
- Each step's unit tests exist and pass under the check that owns them (`check:authz`, `check:tenancy`, `check:soft-delete`, `check:privacy`, `check:uploads`, `check:billing`, `check:unit`).
- The core loop works locally against the docker compose Postgres:
  1. Sign in by magic link (read the link from the dev log).
  2. Create and publish a recipe with a photo.
  3. See it on the public index and detail page while signed out.
  4. Save and rate it from a second account.
  5. Report it, then hide it from the admin queue and confirm it is gone from the public pages.
- The schema and committed migrations agree, and the final report names each new migration so a person can apply it before deploy.
- The final report states what was not verified automatically, because browser tests are out of scope: accessibility (axe), the 375px layout, no-JavaScript rendering in a real browser, and the admin and auth redirects.
- The final report lists what remains open: the retention period, branch protection on `main`, and any scaffolded English screens still exempt from translation.
