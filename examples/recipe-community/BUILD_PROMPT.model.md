<!-- Model-written build prompt, generated 2026-11-16 by sending the same prompt the CLI builds to claude -p over stdin.
     The CLI's own BUILD_PROMPT.md in this folder is the offline template because the adapter's call fails; see REVIEW.md. -->

# Build prompt: recipe-community MVP

## Goal

Build the first usable version of recipe-community: a signed-in home cook can publish a recipe with a photo, and anyone can find and read it on a server-rendered, indexable page, while other signed-in cooks can save it, rate it and report it. Build it on the existing scaffold and within every decision in `DECISIONS.md`, without changing the scaffold's shape.

## What exists already

Read `CLAUDE.md` and `DECISIONS.md` in full before writing code. `CLAUDE.md` is the rules file and its rules are not repeated here. The scaffold already provides the following; use it and do not rebuild it.

- **Stack:** Next.js app router on Vercel (serverless only), with Drizzle over Postgres (local via docker compose). Migrations are generated, committed and applied by a person with `npm run db:migrate`.
- **Sign-in:** Better Auth with email magic links and open, rate-limited signup. Email goes through Resend behind `lib/email.ts` and is logged in development.
- **Accounts:** each person has their own account, with no teams. Domain tables carry `user_id`, and `lib/tenant.ts` provides `withOwner()`.
- **Permissions:** an `is_admin` flag on users and `authorize()` in `lib/authz.ts`. Admin pages live under `app/(admin)`, gated in the layout, with a users list as the first page.
- **Moderation:** the decision is report-and-review, which means a reports table, a `report()` action, a hidden flag on moderated entities, an admin queue and a ban that revokes sessions. The public-content helper is in `lib/moderation.ts`.
- **Deletion:** soft delete with `deleted_at`, `withLive()` in `lib/soft-delete.ts` and a purge after 30 days.
- **Pricing:** free, with no Stripe. A plans file holds one free plan, and limits are read through `lib/billing/entitlements.ts`.
- **Privacy:** GDPR applies. There is a consent banner gating analytics, account export and deletion endpoints, and `lib/account-deletion.ts` lists the tables holding personal data. The retention period is undecided, so do not invent one.
- **Analytics:** PostHog behind `lib/analytics.ts`, with typed events in `lib/analytics-events.ts`.
- **Uploads:** S3-compatible storage behind `lib/storage.ts`, with signed URLs and `lib/upload-policy.ts`.
- **Public pages:** these live in `app/(public)` as server components. A hook refuses `"use client"` there, and `check:ssr` renders each public route without JavaScript.
- **Languages:** next-intl with locale-prefixed routes and `messages/<locale>.json`. A lint rule flags string literals in JSX.
- **Design:** shadcn/ui primitives in `components/ui`, semantic colour tokens for light and dark in `app/globals.css`, and one typeface through `app/fonts.ts`. The targets are WCAG AA and mobile-first.
- **Operations:** pino structured logs through `lib/log.ts`, GitHub Actions running `npm run check`, and Dependabot. The Stop hook runs the check and only warns.
- **Decided against:** feature flags, audit log, impersonation, bulk exports, realtime, public API, Storybook, preview deploys and pre-commit hooks.

Before step 1, open each `lib/` file named above and note what is implemented and what is a stub. Where the scaffold already has a piece (for example the reports table), extend it and do not duplicate it.

## Build this first

1. **Finish the i18n wiring and replace the starter page.**
   - Wrap `next.config.ts` with `createNextIntlPlugin` and add the locale middleware as described in `i18n/request.ts`. Compose it with the existing security headers in `middleware.ts` without loosening them.
   - Rewrite the create-next-app starter `app/page.tsx` so every string comes from messages.
   - Use the locales the scaffold already configures, and add every new key to every `messages/<locale>.json` from here on.
   - *Verify:* `npm run check:lint` and `npm run check:types` pass, and the home page loads under a locale prefix.

2. **Add the recipe schema and migration.** Create these tables in `db/schema`, each with `user_id` and `deleted_at`:
   - `recipes`: title, description, ingredients (ordered list), steps (ordered list), servings, prep minutes, cook minutes, photo storage key, hidden flag and timestamps.
   - `recipe_saves`: one live row per user and recipe.
   - `recipe_ratings`: an integer from 1 to 5, one live row per user and recipe.
   - Generate the migration with `npm run db:generate` in the same commit.
   - *Verify:* `npm run check:migrations` and `npm run check:soft-delete` pass.

3. **Build publish, edit and delete for the author.**
   - Write server actions for create, update and soft delete. Each one calls `authorize()` first, parses its input with a zod schema from `lib/validate.ts`, and scopes writes with `withOwner()`.
   - Add a recipes-per-account limit to the free plan in the plans file, read it through the entitlements module, and refuse creation over the limit. Pick a generous value and flag it in the pull request for the owner to confirm.
   - Build the signed-in pages: a new-recipe form, an edit form and a "my recipes" list. Compose them from `components/ui` primitives, with interactivity in leaf client components.
   - *Verify:* unit tests are added under `tests/authz`, `tests/tenancy`, `tests/billing` and `tests/soft-delete`. They show that a signed-out user cannot create, that user A cannot edit or delete user B's recipe, that an over-limit create is refused, and that a deleted recipe disappears from reads while its row remains.

4. **Add the recipe photo upload.**
   - Allow one photo per recipe, images only, with types and maximum size defined in `lib/upload-policy.ts`.
   - The server action validates type and size, then issues a signed URL from `lib/storage.ts`. The browser uploads directly and the recipe stores the storage key.
   - Require alt text for the photo, or derive it from the title.
   - *Verify:* tests under `tests/uploads` reject a disallowed type and an oversized file, and `npm run check:uploads` passes.

5. **Build the public browse and recipe pages.** Put both under `app/(public)`, inside the scaffold's locale segment.
   - The browse page lists recipes newest first, paginated by a link-based query parameter, showing photo, title, author display name and average rating.
   - The recipe detail page shows the full recipe, average rating and rating count.
   - The detail page exports `generateMetadata` and is listed in `app/sitemap.ts`.
   - Public reads are the one place where rows cross owners. They must go through the public-content helper in `lib/moderation.ts` and `withLive()`, so hidden and deleted recipes never appear.
   - If `lib/tenant.ts` offers no sanctioned way to read across owners for public content, stop and use the `revisit-decision` skill. Do not bypass `withOwner()`.
   - *Verify:* `npm run check:ssr` passes with both routes rendering their main content without JavaScript, and a unit test shows hidden and soft-deleted recipes are excluded from the public query.

6. **Add save and rate.**
   - Write server actions for save and unsave, and for setting or changing a rating from 1 to 5. Each requires a session, calls `authorize()` and parses its input with zod. A user cannot rate their own recipe.
   - Rating again updates the existing row. The average is computed in the query and is not stored client-side.
   - Add leaf client components for the save button and rating control on the recipe page. They are real buttons, operable by keyboard and labelled from messages, and they call `router.refresh()` after the mutation.
   - Signed-out visitors see a sign-in link in place of these controls.
   - Add a signed-in "saved recipes" page.
   - *Verify:* unit tests cover a duplicate save being idempotent, a second rating replacing the first, out-of-range ratings being refused, self-rating being refused, and the average being correct.

7. **Add report and the moderation queue.**
   - Put a "report" control on the recipe page that calls the `report()` action with a reason from a fixed enum and an optional note parsed by zod.
   - Add an admin queue page under `app/(admin)`, relying on the layout's gate. It lists open reports and offers three actions: dismiss, hide the recipe, and ban the author (which revokes their sessions).
   - *Verify:* unit tests show that a non-admin cannot hide or ban, that a hidden recipe leaves the browse page, the detail page and the sitemap, and that a ban revokes sessions. `npm run check:admin` passes.

8. **Close the privacy and analytics loop.**
   - Add `recipes`, `recipe_saves`, `recipe_ratings` and any reports rows to `lib/account-deletion.ts` and to the account export.
   - Decide and document in the pull request what happens to a deleted user's photos in object storage. They must be removed.
   - Declare `recipe_published`, `recipe_saved`, `recipe_rated` and `recipe_reported` in `lib/analytics-events.ts` with ids and enums only, and send them through `track()` from the server actions. Nothing fires before consent.
   - Confirm the 30-day purge covers the new tables and runs through the platform's cron.
   - *Verify:* a test under `tests/privacy` shows that deleting an account removes that user's recipes, saves and ratings, and `npm run check:privacy` passes.

9. **Check the whole thing and write it up.**
   - Run `npm run check` and fix what fails.
   - Walk the flow locally in a 375px viewport and in dark mode: sign in by magic link (read the link from the dev log), publish with a photo, view it signed out, then save, rate and report from a second account, and hide it as admin.
   - *Verify:* the pull request description states that a migration must be applied with `npm run db:migrate` before deploy, names the recipe limit chosen, and lists anything found stubbed in the scaffold.

## Do not

- Do not add passwords, social login, teams, organisations or roles beyond the admin flag.
- Do not add Stripe, paid plans or trials, and do not hardcode a limit outside the plans file.
- Do not add `"use client"` to any page or layout under `app/(public)`, and do not fetch public recipe content on the client.
- Do not add realtime, polling, sockets, background workers or in-memory state. Rating counts update on refresh.
- Do not add a public API or `/api` routes for recipes. Mutations are server actions.
- Do not add feature flags, an audit log, impersonation, bulk export, Storybook, preview deploys or pre-commit hooks.
- Do not add new browser tests. Testing is unit-only by decision, so put new coverage in Vitest and keep logic out of components. Leave the existing `check:*` scripts exactly as they are.
- Do not write uploads to the filesystem or `public/`, and do not accept a file without server-side type and size validation.
- Do not hard-delete rows outside the purge job, and do not run migrations automatically on deploy.
- Do not send recipe titles, notes, emails or any free text as analytics properties, and do not load analytics before consent.
- Do not invent a retention period. It is an open note for the owner.
- Do not add a dependency without recording why in `DECISIONS.md`. To depart from any decision, use the `revisit-decision` skill.

## Done when

- `npm run check` exits clean with every `check:*` script passing. No check, hook or settings entry may be weakened, skipped or edited to get there.
- The Stop hook only warns. A turn that ends with a failing check is not finished, and its output is the next task.
- Each step's verification above holds, and the new tests exist under `tests/authz`, `tests/tenancy`, `tests/billing`, `tests/soft-delete`, `tests/uploads` and `tests/privacy`.
- The walk-through in step 9 works end to end on a phone-sized viewport, in both colour schemes and in every configured locale, with no string literals in JSX.
- The schema and committed migrations agree, and the pull request description says the migration must be applied manually before deploy.
