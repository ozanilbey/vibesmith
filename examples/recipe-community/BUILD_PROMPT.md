# Build prompt for recipe-community

Before anything else, read `CLAUDE.md` and `DECISIONS.md` in this repository. They record decisions
that were made deliberately. If a step below seems to require deviating from one, stop and ask
(the `revisit-decision` skill is the way to change one) instead of working around it. Hooks in
`.claude/settings.json` will refuse some deviations outright. Run `npm run check` before declaring any step done.

## Goal

Build the first usable version of a community recipe site: a signed-in home cook can publish a recipe with a photo, and anyone can find and read it on a server-rendered public page. Other signed-in cooks can save it to their own collection and rate it from 1 to 5, and an admin can review reported recipes and hide them.

## What exists already

The scaffold is generated and passing its own checks. Read `DECISIONS.md` and `CLAUDE.md` before writing code; the rules in `CLAUDE.md` apply to every step below and are not repeated here.

- **Stack:** Next.js on Vercel (serverless only), Drizzle over Postgres (local via docker compose), migrations generated and committed, applied by a person with `npm run db:migrate`.
- **Sign-in:** Better Auth with email magic links, open signup, rate limited. Email goes through Resend behind `lib/email.ts` and is logged in development.
- **Accounts:** each person works alone. Domain tables carry `user_id`, and queries go through `withOwner()` from `lib/tenant.ts`.
- **Permissions:** an `is_admin` flag and one `authorize()` helper in `lib/authz.ts`. There are no roles, no audit log and no impersonation.
- **Admin:** the `app/(admin)` route group is gated in its layout and noindex, with a users list as its first page.
- **Moderation:** report-and-review pieces are scaffolded: a reports table, a `report()` action, a hidden flag, the `lib/moderation.ts` helper, and a ban that revokes sessions.
- **Deletion:** soft delete with `deleted_at`, `withLive()` from `lib/soft-delete.ts`, and a purge route for a scheduler to call after 30 days.
- **Public pages:** server components under `app/(public)`. A hook refuses `"use client"` there, and `check:ssr` guards it.
- **Uploads:** S3-compatible storage behind `lib/storage.ts`, signed URLs, and type and size policy in `lib/upload-policy.ts`.
- **Languages:** next-intl with locale-prefixed routes and messages in `messages/<locale>.json`. The scaffolded English screens are exempted by path in `config/eslint/i18next.mjs`.
- **Pricing:** free. One free plan in the plans file, with limits read through `lib/billing/entitlements.ts`. There is no Stripe.
- **Privacy and analytics:** GDPR applies. There is a consent banner, account export and deletion endpoints, and `lib/account-deletion.ts`. PostHog sits behind `lib/analytics.ts`, with events typed in `lib/analytics-events.ts`.
- **Design:** shadcn/ui primitives in `components/ui`, semantic colour tokens for light and dark in `app/globals.css`, one typeface through `app/fonts.ts`, WCAG AA, mobile-first.
- **Quality:** Vitest only, pino logs through `lib/log.ts`, GitHub Actions running `npm run check`, and a Stop hook that shows failing checks as a warning.

## Build this first

1. **Finish the i18n wiring.**
   - Wrap `next.config.ts` with `createNextIntlPlugin` and add the locale middleware as described in `i18n/request.ts`, keeping the security headers in `middleware.ts` intact.
   - Use the locales already configured in the scaffold. The second language is not named in `DECISIONS.md`, so if only English is configured, do not pick one yourself: put every new string in `messages/en.json` and report that the second locale needs choosing.
   - *Verify:* `check:types` and `check:lint` pass, and a unit test asserts that every configured locale's message file has the same keys.

2. **Add the recipe schema and one migration.**
   - Create these tables in `db/schema`, each with `user_id` and `deleted_at`:

     | Table | Columns and constraints |
     |---|---|
     | `recipes` | Slug (unique), title, description, ingredients (ordered list of strings), steps (ordered list of strings), servings, total minutes, photo storage key, and the hidden flag from the moderation scaffold |
     | `recipe_saves` | Unique on user and recipe |
     | `recipe_ratings` | Integer score from 1 to 5, unique on user and recipe |

   - Generate the migration with `npm run db:generate` in the same commit.
   - List all three tables in `lib/account-deletion.ts` and include them in the account export.
   - *Verify:* `check:migrations`, `check:soft-delete` and `check:privacy` pass, and the deletion test covers a user's recipes, saves and ratings.

3. **Resolve public reads before building pages.**
   - Recipes are owned by one user but read by everyone, and the rules file routes every query through `withOwner()`.
   - Read `lib/tenant.ts` and `lib/moderation.ts` to find the sanctioned way to read published content across owners.
   - If there is none, stop and use the `revisit-decision` skill to record one. Do not write an unscoped query around the helper.
   - Put the result in one module, for example `lib/recipes/queries.ts`, that excludes soft-deleted and hidden rows.
   - *Verify:* unit tests show that a hidden recipe and a soft-deleted recipe are absent from public reads, and `check:tenancy` still passes.

4. **Build publish, edit and delete for the signed-in cook.**
   - Add server actions for create, update and delete (which sets `deleted_at`).
   - Each action calls `authorize()` first, parses input with a zod schema from `lib/validate.ts`, takes the user from `getSession()`, and is owner-scoped.
   - Add a "recipes per account" limit to the free plan and enforce it through `lib/billing/entitlements.ts`.
   - Build the form and a "My recipes" page outside `app/(public)`, from `components/ui` primitives, with all text in messages.
   - *Verify:* unit tests show that a signed-out call is refused, that user A cannot edit or delete user B's recipe, that invalid input is rejected, and that the create over the limit is refused (`check:authz`, `check:tenancy`, `check:billing`).

5. **Add the recipe photo upload.**
   - Use one photo per recipe, sent by signed URL from `lib/storage.ts`.
   - Add an image-only policy with a size cap to `lib/upload-policy.ts` and check it server-side before the URL is issued.
   - Store only the storage key on the recipe. Every rendered photo has alt text derived from the recipe title.
   - *Verify:* `check:uploads` passes, with tests that a non-image type and an oversized file are refused.

6. **Build the public pages in `app/(public)`.**
   - Build a browse page with the newest recipes, paginated, showing photo, title, average rating and rating count.
   - Build a recipe page at a slug URL showing ingredients, steps, servings, time, the author's display name and the rating summary.
   - Both are server components. The recipe page exports `generateMetadata`, and recipes are listed in `app/sitemap.ts`.
   - Save, rate and report controls are small leaf client components that live outside `app/(public)` and are imported into it.
   - *Verify:* `check:ssr` passes, and a unit test of the sitemap function shows that it includes a published recipe and excludes hidden and soft-deleted ones.

7. **Build save and rate.**
   - Add server actions `saveRecipe`, `unsaveRecipe` and `rateRecipe`, with the same guards as step 4.
   - Saving is idempotent. Rating again replaces the user's previous score. A cook cannot rate their own recipe.
   - Add a "Saved recipes" page for the signed-in user.
   - Keep the average and count calculation in a pure function in `lib/recipes/`.
   - After a mutation, call `router.refresh()`.
   - *Verify:* unit tests cover a double save producing one row, a re-rate updating rather than duplicating, scores outside 1 to 5 being refused, a self-rating being refused, and the average calculation including the zero-ratings case.

8. **Connect recipes to moderation.**
   - Add a "Report" control on the recipe page that calls the scaffolded `report()` action with a reason enum.
   - Add an admin queue page under `app/(admin)` listing open reports, with actions to hide the recipe, dismiss the report, or ban the author.
   - Do not add gating inside the page; the layout handles it.
   - *Verify:* unit tests show that a non-admin calling hide, dismiss or ban is refused, that hiding removes the recipe from the step 3 public reads, and that a ban revokes the user's sessions.

9. **Declare the analytics events.**
   - Add `recipe_published`, `recipe_saved`, `recipe_rated` and `recipe_reported` to `lib/analytics-events.ts`.
   - Send them through `track()` with only ids and enums (recipe id, score, reason enum). Never send titles or other text.
   - Tracking stays behind consent.
   - *Verify:* event property types reject strings other than ids and enums at compile time, and `check:privacy` and `check:client-bundle` pass.

## Do not

- **Payments:** do not add Stripe, paid plans, trials or any limit hardcoded outside the entitlements module.
- **Sign-in:** do not add passwords, social login, invite-only signup or a waitlist.
- **Teams and permissions:** do not add teams, organisations, shared cookbooks, roles beyond the admin flag, impersonation, an audit log or bulk export.
- **API and realtime:** do not add a public API or `/api/v1` routes. Do not add sockets, server-sent events, polling or live-updating ratings.
- **Background work:** do not add workers or in-memory state. The purge route is called by a scheduler and is not something to run in-process.
- **Tests and tooling:** do not add Playwright, axe browser tests, Storybook, feature flags, a pre-commit hook or preview deploys.
- **Public routes:** do not put `"use client"` on a page or layout in `app/(public)`.
- **Files:** do not write uploads to the filesystem or `public/`.
- **UI:** do not use raw colour values, link-tag fonts, string literals in JSX, or a div with a click handler.
- **Deletes:** do not hard-delete outside the purge route.
- **Migrations:** do not edit an applied migration or apply migrations on deploy.
- **Email:** do not send email beyond the magic link (no notification or digest emails in the MVP).
- **Dependencies:** do not add a dependency without recording why in `DECISIONS.md`.
- **Retention:** do not invent a retention period. It is undecided, so leave the note as it is.
- **Gates:** do not weaken a check, hook or settings entry. To change a decision, use the `revisit-decision` skill.

## Done when

- `npm run check` exits clean with every `check:*` script passing, with no skips and no weakened checks.
- Each of the steps above has the unit tests named in its "Verify" line, and they pass as part of that run.
- The new migration is committed alongside the schema change, and your final summary says that `npm run db:migrate` must be run by a person before deploying.
- With local Postgres running, the flow works in development: sign in by magic link (read from the dev log), publish a recipe with a photo, see it on the browse and recipe pages, save and rate it from a second account, report it, and hide it from the admin queue so it disappears from the public pages.
- Your final summary lists anything left open for a person: the second locale if it was not configured, the outcome of step 3 if it needed a revisited decision, the undecided retention period, and the scheduler for the purge route.
