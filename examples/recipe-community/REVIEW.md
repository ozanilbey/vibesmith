# Review: recipe-community

Idea: *a community site where home cooks publish recipes and others save and rate them*.
Persona: a side project with public content: free, indexable, moderated, magic links. Run on
2026-11-16 with Claude attached, `--answers answers.json --depth thorough --no-scaffold --no-install`,
again on 2026-11-17 after F1 to F4 were fixed, and on 2026-11-28 after F5 and F6 with
`pm.audience=public` added to the answer file; the documents in this folder are from that sixth
run.

Result: 39 decisions, 38 answered, 1 not applicable (`pm.trial`, since pricing is free).
17 checks (21 in the first run), 5 hooks, 8 denials, 88 files (89, 94). Finding ids are defined in
`../README.md`.

## 1. Answer fidelity

Pass. All 38 answers recorded as given; `pm.trial` correctly not applicable. Magic link implies
Resend, which was also answered, so no implied status appears.

## 2. Enforcement fidelity

Pass both ways: 44 rules, 12 decision checks, 5 hooks, 8 denials, 72 decision files, and the 10
actions that `do.testing=unit` suppresses are absent: the checks `admin`, `a11y`, `responsive`
and `auth`, the five `*.spec.ts` files (admin gate, axe, mobile viewport, no-JS rendering,
protected redirect) and the `@axe-core/playwright` package. Each is recorded in `DECISIONS.md` as a
note under the decision that wanted it. The `"use client"` hook is present for `pe.rendering=ssr`;
the Stop hook is the warning variant and `CLAUDE.md` lists it without "(blocks)", matching
`do.stop-check=warn`.

## 3. Build prompt

First run: the template (F1). Second run: the model's, 9,275 bytes. It found the same problem the
2026-11-16 comparison prompt found: public pages must read recipes across owners while
`pe.tenancy=single` sends every query through `withOwner()`, and it says "if the ownership-scoping
rule cannot express a public read of other cooks' recipes, stop and use the `revisit-decision`
skill. Do not bypass the helper." That is the right instruction and still a bank gap (F5). It
reads the testing decision correctly now that the project matches it: "Tests are Vitest unit tests
only, so there are no browser tests" and "do not add Playwright, browser tests or Storybook; keep
logic in plain modules that Vitest can test", with no existing Playwright checks to explain away.
It also forbids free text in analytics properties and refuses to invent a retention period.

## 4. Technical judgment

- **Unit-only testing was not what was built (F3, fixed).** First run: `CLAUDE.md` said browser
  tests were out of scope while four checks ran Playwright. Second run: `do.testing=unit` carries
  a `suppress` that vetoes `playwright test` checks, `*.spec.ts` files and Playwright packages;
  the four checks, five specs and `@axe-core/playwright` are gone and each has a note in
  `DECISIONS.md`. Accessibility and responsive design therefore hold as advisory here, which is
  what the option always claimed.
- **Single tenancy fights public content (F5, fixed).** The rule "every domain table has user_id
  and every query goes through withOwner()" was right for private per-user data and wrong for the
  browse page, the recipe page and the sitemap, which are the product. Sixth run: `lib/tenant.ts`
  gains `withPublic()` and `publicWhere()`, the one sanctioned read across owners, on tables with
  an `is_public` column; the rule says so, the isolation test has two cases for it, and the
  model's prompt uses it without being told: recipes and ratings carry `is_public`, "all reads go
  through `withPublic()` combined with `withLive()` and the moderation helper", and it refuses to
  denormalise an average onto the recipe row because that would write to another owner's row.
- **No audit log next to a moderation queue.** My answer, and the bank let it through. Hiding a
  recipe and banning a cook are the actions a maintainer most wants a record of. `ad.moderation=queue`
  could imply `ad.audit=log` the way impersonation does.
- **Billing vocabulary on a free site.** `pm.pricing=free` still writes a plans file, an
  entitlements module and `check:billing`. Defensible as "limits live in one place", but the words
  are a tell (F6).
- **The topic called "search" is about Google (F6, fixed).** For a recipe site the engineer
  expects site search; the topic is now `SEO`.
- The rest fits: GDPR with consent-gated PostHog, object storage for photos with a server-side
  upload policy, next-intl, Vercel with manual migrations, Dependabot on GitHub.

## 5. Bank gaps

- Site search (full text, filters by ingredient), the first feature a recipe site needs.
- Image processing for uploads (resize, strip metadata).
- Caching or ISR for public pages that change rarely and are read often.
- Comments and spam, beyond report-and-review.

## 6. Full offline scaffold

Run on 2026-11-17 after the fixes, and again on 2026-11-28 with the public read (16 of 17 pass;
`check:tenancy` runs the two public-read cases and only `check:audit` fails, F13; the first
version of the public-read test asserted on the whole statement, which selects `user_id`, and was
narrowed to the where clause before this run). The 2026-11-17 run, with the same answers and
`--offline`, with create-next-app and `npm install`, then every `check:*` script by hand: 15 of 17
pass: types, format, unit, secrets,
client-bundle, billing, privacy, authz, soft-delete, tokens, ssr, tenancy, migrations, uploads
and ci-config. No Playwright package or config is installed (F3). The two failures:

- `check:lint`: 27 `i18next/no-literal-string` errors across the admin pages
  (`app/(admin)/layout.tsx`, `admin/page.tsx`, `admin/users/page.tsx`,
  `admin/moderation/page.tsx`), `components/consent-banner.tsx` and the starter `app/page.tsx`.
  `pe.i18n=multi` makes a literal string in JSX a lint error, and the templates from
  `ad.admin-ui=builtin`, `ad.moderation=queue` and `pm.privacy=gdpr` carry English literals. A
  fresh scaffold that combines i18n with any of them fails its own lint gate (F16).
- `check:audit`: 32 vulnerabilities (2 critical) through Vitest's dependency tree (F13). Fixed
  2026-11-29: the 2026-11-28 tree upgraded in place to Vitest 5 passes `check:audit` and
  `check:fast` (D20).

## Verdict

Correct against the answers in every run. The second full scaffold found a new template bug on
the i18n path (F16). Both findings that mattered are fixed: F3 on 2026-11-17 and F5 on
2026-11-28, after which the model-written prompt builds the public pages on the sanctioned read
instead of telling the agent to stop.
