// Created by create-claude-app for decision ds.tokens=tokens-file. See DECISIONS.md.
// Reads design/tokens.json (W3C design tokens: groups of { $value, $type }) and writes
// app/tokens.css with one CSS variable per token, --token-<group>-<name>, in :root. The prefix
// keeps them out of Tailwind's own --color-* namespace; app/globals.css may reference them
// (e.g. --background: var(--token-color-background)). Run with `npm run tokens`; CI checks the
// output is committed and current. Aliases of the form "{color.primary}" are resolved.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

const root = process.cwd();
const source = join(root, "design", "tokens.json");
const target = join(root, "app", "tokens.css");

const tokens = JSON.parse(readFileSync(source, "utf8"));

/** Flattens groups into [path[], value]. Keys starting with "$" are metadata, not tokens. */
function collect(node, path, out) {
  for (const [key, child] of Object.entries(node)) {
    if (key.startsWith("$") || child === null || typeof child !== "object") continue;
    if ("$value" in child) out.push([[...path, key], child.$value]);
    else collect(child, [...path, key], out);
  }
  return out;
}

const entries = collect(tokens, [], []);
const byPath = new Map(entries.map(([path, value]) => [path.join("."), value]));

function resolve(value, seen = new Set()) {
  if (Array.isArray(value)) return value.map((v) => resolve(v, seen)).join(", ");
  if (typeof value !== "string") return String(value);
  return value.replace(/\{([^}]+)\}/g, (_, ref) => {
    if (seen.has(ref)) throw new Error(`circular token alias: ${ref}`);
    if (!byPath.has(ref)) throw new Error(`unknown token alias: {${ref}}`);
    return resolve(byPath.get(ref), new Set([...seen, ref]));
  });
}

const lines = entries.map(([path, value]) => `  --token-${path.join("-")}: ${resolve(value)};`);
const css = [
  "/* Generated from design/tokens.json by scripts/build-tokens.mjs. Do not edit; run `npm run tokens`. */",
  "/* Import once from app/globals.css or app/layout.tsx to make the variables available. */",
  ":root {",
  ...lines,
  "}",
  "",
].join("\n");

mkdirSync(dirname(target), { recursive: true });
writeFileSync(target, css);
console.log(`wrote ${entries.length} tokens to app/tokens.css`);
