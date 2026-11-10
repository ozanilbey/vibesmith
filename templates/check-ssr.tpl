// Created by create-claude-app for decision pe.rendering=ssr. See DECISIONS.md.
// Static check (no build, no server): fails if any page.tsx or layout.tsx under app/(public)
// carries a "use client" directive. Run as check:ssr.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const root = process.cwd();
const publicDir = join(root, "app", "(public)");
const directive = /^\s*(["'])use client\1\s*;?\s*$/m;
const offenders = [];

function walk(dir) {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) walk(full);
    else if (
      (entry === "page.tsx" || entry === "layout.tsx") &&
      directive.test(readFileSync(full, "utf8"))
    ) {
      offenders.push(relative(root, full));
    }
  }
}

if (existsSync(publicDir)) walk(publicDir);

if (offenders.length) {
  console.error("check-ssr: public routes must be server components (DECISIONS.md, pe.rendering):");
  for (const file of offenders) console.error(`  ${file}`);
  process.exit(1);
}
console.log("ok");
