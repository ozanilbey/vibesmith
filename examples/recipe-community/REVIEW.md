# Review: recipe-community

Idea: *a community site where home cooks publish recipes and others save and rate them*.
Persona: a side project with public content: free, indexable, moderated, magic links. Run on
2026-11-16 with Claude attached, `--answers answers.json --depth thorough --no-scaffold --no-install`.

Result: 38 decisions, 37 answered, 1 not applicable (`pm.trial`, since pricing is free).
21 checks, 5 hooks, 8 denials, 94 files. Finding ids are defined in `../README.md`.

## 1. Answer fidelity

Pass. All 37 answers recorded as given; `pm.trial` correctly not applicable. Magic link implies
Resend, which was also answered, so no implied status appears.

## 2. Enforcement fidelity

Pass both ways: 44 rules, 16 decision checks, 5 hooks, 8 denials, 77 decision files. The
`"use client"` hook is present for `pe.rendering=ssr`; the Stop hook is the warning variant and
`CLAUDE.md` lists it without "(blocks)", matching `do.stop-check=warn`.

## 3. Build prompt

Template (F1). The model-written version (`BUILD_PROMPT.model.md`) is thorough and found a real
problem in the scaffold: public pages must read recipes across owners, but `pe.tenancy=single`
makes every query go through `withOwner()`. The prompt says "if `lib/tenant.ts` offers no
sanctioned way to read across owners for public content, stop and use the revisit-decision
skill". That is the right instruction and also a bank gap (F5). It also respects `do.testing=unit`
("do not add new browser tests") while telling the agent to leave the existing `check:*` scripts
alone, which is the only coherent thing to say given F3.

## 4. Technical judgment

- **Unit-only testing is not what was built (F3).** `do.testing=unit` says "answers that would
  add browser tests record them as advisory instead", and `CLAUDE.md` says browser tests are out of
  scope by decision. Yet four checks run Playwright: `check:admin`, `check:a11y`,
  `check:responsive`, `check:auth`. The engine has no demotion step; the consequence text promises
  one.
- **Single tenancy fights public content (F5).** The rule "every domain table has user_id and
  every query goes through withOwner()" is right for private per-user data and wrong for the
  browse page, the recipe page and the sitemap, which are the product.
- **No audit log next to a moderation queue.** My answer, and the bank let it through. Hiding a
  recipe and banning a cook are the actions a maintainer most wants a record of. `ad.moderation=queue`
  could imply `ad.audit=log` the way impersonation does.
- **Billing vocabulary on a free site.** `pm.pricing=free` still writes a plans file, an
  entitlements module and `check:billing`. Defensible as "limits live in one place", but the words
  are a tell (F6).
- **The topic called "search" is about Google (F6).** For a recipe site the engineer expects
  site search; `pe.rendering` is SEO.
- The rest fits: GDPR with consent-gated PostHog, object storage for photos with a server-side
  upload policy, next-intl, Vercel with manual migrations, Dependabot on GitHub.

## 5. Bank gaps

- Site search (full text, filters by ingredient), the first feature a recipe site needs.
- Image processing for uploads (resize, strip metadata).
- Caching or ISR for public pages that change rarely and are read often.
- Comments and spam, beyond report-and-review.

## Verdict

Correct against the answers; the two findings that matter (F3, F5) are both cases where a true
statement in the bank is not what the engine builds.
