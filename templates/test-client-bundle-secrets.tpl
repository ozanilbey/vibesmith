// Created by create-claude-app (security). See DECISIONS.md.
// Fails when a secret could reach the client bundle: a NEXT_PUBLIC_ variable whose name looks
// secret, or a "use client" file reading a server-only variable from process.env.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();
const SECRET_NAME = /SECRET|KEY|TOKEN|PASSWORD/;
const ALLOWED_SUFFIXES = ["PUBLISHABLE_KEY", "POSTHOG_KEY"];

function read(path: string): string {
  return existsSync(path) ? readFileSync(path, "utf8") : "";
}

function walk(dir: string, out: string[] = []): string[] {
  if (!existsSync(dir)) return out;
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (/\.(ts|tsx|js|jsx|mjs)$/.test(entry)) out.push(full);
  }
  return out;
}

describe("client bundle", () => {
  it("has no NEXT_PUBLIC_ variable that looks like a secret", () => {
    const source = read(join(root, ".env.example")) + read(join(root, "lib/env.ts"));
    const names = [...new Set(source.match(/NEXT_PUBLIC_[A-Z0-9_]+/g) ?? [])];
    const suspicious = names.filter(
      (name) => SECRET_NAME.test(name) && !ALLOWED_SUFFIXES.some((s) => name.endsWith(s)),
    );
    expect(suspicious, "secret-looking NEXT_PUBLIC_ variables").toEqual([]);
  });

  it("has no client component reading server-only env", () => {
    const files = [...walk(join(root, "app")), ...walk(join(root, "components"))];
    const offenders: string[] = [];
    for (const file of files) {
      const code = readFileSync(file, "utf8");
      if (!/["']use client["']/.test(code)) continue;
      for (const match of code.matchAll(/process\.env\.([A-Za-z0-9_]+)/g)) {
        const name = match[1] ?? "";
        if (!name.startsWith("NEXT_PUBLIC_") && name !== "NODE_ENV") {
          offenders.push(`${file.slice(root.length + 1)}: process.env.${name}`);
        }
      }
    }
    expect(offenders, "server-only env read inside a client component").toEqual([]);
  });
});
