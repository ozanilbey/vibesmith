// Created by create-claude-app for decision ds.accessibility=aa. See DECISIONS.md.
// eslint-plugin-jsx-a11y recommended rules as errors, for every JSX file. Merged into
// eslint.config.mjs automatically; do not disable rules here, fix the markup.
import nextVitals from "eslint-config-next/core-web-vitals";

// eslint-config-next registers the jsx-a11y plugin itself (and redefining it is an error), so the
// plugin is taken from its config rather than installed again: the plugin's own peer range lags
// the ESLint major create-next-app ships, and a second copy at the root fails npm install (F24).
const jsxA11y = nextVitals.flat(Infinity).find((entry) => entry?.plugins?.["jsx-a11y"])?.plugins["jsx-a11y"];
if (!jsxA11y) throw new Error("eslint-config-next/core-web-vitals no longer registers jsx-a11y; see config/eslint and DECISIONS.md");
const recommended = jsxA11y.flatConfigs.recommended;

// This fragment only sets rule levels. The rules the recommended config keeps off (a deprecated
// one among them) stay off; the others are raised to "error" with their options kept.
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
