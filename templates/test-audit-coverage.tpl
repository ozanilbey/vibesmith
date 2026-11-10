// Created by create-claude-app for decision ad.audit=log. See DECISIONS.md.
// Every server action file under app/ (a file containing "use server" with exported async
// functions) must call audit(). A fresh scaffold has no server actions, so this passes trivially;
// it starts biting with the first action you write. Pure file walk, no database.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const appDir = join(root, "app");

function walk(dir: string): string[] {
  let entries: string[];
  try {
    entries = readdirSync(dir);
  } catch {
    return [];
  }
  return entries.flatMap((name) => {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) return walk(full);
    return /\.tsx?$/.test(name) ? [full] : [];
  });
}

function isServerActionFile(source: string): boolean {
  return /^\s*["']use server["']/m.test(source) && /export\s+async\s+function/.test(source);
}

describe("audit coverage", () => {
  it("every server action file under app/ calls audit()", () => {
    const offenders = walk(appDir)
      .filter((file) => isServerActionFile(readFileSync(file, "utf8")))
      .filter((file) => !readFileSync(file, "utf8").includes("audit("))
      .map((file) => relative(root, file));
    expect(offenders, `server actions without audit(): ${offenders.join(", ")}`).toEqual([]);
  });
});
