// Created by create-claude-app for decision ds.accessibility=aa. See DECISIONS.md.
// eslint-plugin-jsx-a11y recommended rules as errors, for every JSX file. Merged into
// eslint.config.mjs automatically; do not disable rules here, fix the markup.
import jsxA11y from "eslint-plugin-jsx-a11y";

const recommended = jsxA11y.flatConfigs.recommended;

// eslint-config-next already registers the jsx-a11y plugin; redefining it is an error, so this
// fragment only sets rule levels.
const config = [
  {
    files: ["**/*.{jsx,tsx}"],
    rules: Object.fromEntries(Object.keys(recommended.rules).map((rule) => [rule, "error"])),
  },
];

export default config;
