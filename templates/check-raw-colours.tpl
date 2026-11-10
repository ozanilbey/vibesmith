// Created by create-claude-app for decision ds.theming. See DECISIONS.md.
// Fails when a component uses a raw colour instead of a semantic token: hex, rgb()/hsl(), or a
// Tailwind palette class such as bg-red-500. Scans app/**/*.tsx and components/**/*.tsx; the
// token files app/globals.css and app/tokens.css are where raw values belong and are skipped.
// A line may opt out with the comment `raw-colour-ok` (say why).
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const root = process.cwd();
const roots = ["app", "components"];
const skip = new Set(["app/globals.css", "app/tokens.css"]);

const palette =
  "red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|slate|gray|zinc|neutral|stone";
const patterns = [
  { name: "hex colour", re: /#[0-9a-fA-F]{3,8}\b/ },
  { name: "rgb()/hsl()", re: /\b(?:rgba?|hsla?)\(/ },
  { name: "palette class", re: new RegExp(`-(?:${palette})-\\d{2,3}\\b`) },
];

function walk(dir) {
  let entries;
  try {
    entries = readdirSync(dir);
  } catch {
    return [];
  }
  return entries.flatMap((name) => {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) return walk(full);
    return name.endsWith(".tsx") ? [full] : [];
  });
}

const findings = [];
for (const file of roots.flatMap((r) => walk(join(root, r)))) {
  const rel = relative(root, file).split("\\").join("/");
  if (skip.has(rel)) continue;
  const lines = readFileSync(file, "utf8").split("\n");
  lines.forEach((line, i) => {
    if (line.includes("raw-colour-ok")) return;
    for (const { name, re } of patterns) {
      const m = re.exec(line);
      if (m) findings.push(`${rel}:${i + 1}: ${name} "${m[0]}"`);
    }
  });
}

if (findings.length > 0) {
  console.error(
    "Raw colours found; use semantic tokens (bg-background, text-muted-foreground) instead:",
  );
  for (const f of findings) console.error("  " + f);
  process.exit(1);
}
console.log("ok");
