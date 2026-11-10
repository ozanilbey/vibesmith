// Created by create-claude-app for decision pe.i18n=multi. See DECISIONS.md.
// Flags string literals in JSX markup so every user-facing string goes through next-intl.
// Loaded automatically by eslint.config.mjs.
import i18next from "eslint-plugin-i18next";

const i18nextConfig = [
  {
    files: ["app/**/*.tsx", "components/**/*.tsx"],
    plugins: { i18next },
    rules: {
      "i18next/no-literal-string": ["error", { markupOnly: true }],
    },
  },
];

export default i18nextConfig;
