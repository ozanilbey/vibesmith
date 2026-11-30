// Created by create-claude-app for decision ds.accessibility=aa. See DECISIONS.md.
// eslint-plugin-jsx-a11y recommended rules as errors, for every JSX file. Merged into
// eslint.config.mjs automatically; do not disable rules here, fix the markup.
import jsxA11y from "eslint-plugin-jsx-a11y";

const recommended = jsxA11y.flatConfigs.recommended;

// eslint-config-next already registers the jsx-a11y plugin; redefining it is an error, so this
// fragment only sets rule levels. The rules the recommended config keeps off (a deprecated one
// among them) stay off; the others are raised to "error" with their options kept.
const levelOf = (setting) => (Array.isArray(setting) ? setting[0] : setting);
const config = [
  {
    files: ["**/*.{jsx,tsx}"],
    rules: Object.fromEntries(
      Object.entries(recommended.rules)
        .filter(([, setting]) => levelOf(setting) !== "off")
        .map(([rule, setting]) => [rule, Array.isArray(setting) ? ["error", ...setting.slice(1)] : "error"]),
    ),
  },
];

export default config;
