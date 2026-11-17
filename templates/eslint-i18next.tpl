// Created by create-claude-app for decision pe.i18n=multi. See DECISIONS.md.
// Flags string literals in JSX markup so every user-facing string goes through next-intl.
// Loaded automatically by eslint.config.mjs. The screens other decisions scaffold are written in
// English and exempted by path below; when you rewrite one with messages, delete its line here
// so the rule starts guarding it. Shrinking this list is progress; growing it needs a reason in
// DECISIONS.md.
import i18next from "eslint-plugin-i18next";

const i18nextConfig = [
  {
    files: ["app/**/*.tsx", "components/**/*.tsx"],
    ignores: [
      "app/page.tsx", // the starter page; replace it with the product
      "app/(admin)/**", // built-in admin pages (ad.admin-ui, ad.moderation)
      "app/(public)/waitlist/**", // the waitlist form (pm.signup=waitlist)
      "components/consent-banner.tsx", // pm.privacy=gdpr
      "components/impersonation-banner.tsx", // ad.impersonation=audited
      "components/ui/**", // shadcn primitives
    ],
    plugins: { i18next },
    rules: {
      "i18next/no-literal-string": ["error", { markupOnly: true }],
    },
  },
];

export default i18nextConfig;
