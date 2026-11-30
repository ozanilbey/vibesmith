// Created by create-claude-app for decision ds.accessibility=best-effort. See DECISIONS.md.
// eslint-plugin-jsx-a11y recommended rules as warnings, for every JSX file. Fix warnings when
// touching a file; do not suppress them. Merged into eslint.config.mjs automatically.
import jsxA11y from "eslint-plugin-jsx-a11y";

const recommended = jsxA11y.flatConfigs.recommended;

// eslint-config-next already registers the jsx-a11y plugin; redefining it is an error, so this
// fragment only sets rule levels. The rules the recommended config keeps off (a deprecated one
// among them) stay off; the others are raised to "warn" with their options kept.
const levelOf = (setting) => (Array.isArray(setting) ? setting[0] : setting);
const config = [
  {
    files: ["**/*.{jsx,tsx}"],
    rules: Object.fromEntries(
      Object.entries(recommended.rules)
        .filter(([, setting]) => levelOf(setting) !== "off")
        .map(([rule, setting]) => [rule, Array.isArray(setting) ? ["warn", ...setting.slice(1)] : "warn"]),
    ),
  },
];

export default config;
