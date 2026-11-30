// Engine: reads templates/<key>.tpl and fills the three placeholders, {{name}}, {{idea}} and
// {{idea_jsx}} (the idea escaped for JSX text). Nothing cleverer: the bank decides what to write,
// templates only say how. materialize.ts is the caller.

// Modules
import { access, readFile } from "node:fs/promises";
import { join } from "node:path";
import { packageRoot } from "./bank.js";

// Where templates live
export interface TemplateVars {
  name: string;
  idea: string;
}

export const templatesDir = join(packageRoot, "templates");

// Existence
export class MissingTemplateError extends Error {
  constructor(public readonly keys: string[]) {
    super(`Missing templates: ${keys.join(", ")}`);
  }
}

/** Whether templates/<key>.tpl exists. */
export async function templateExists(key: string): Promise<boolean> {
  try {
    await access(join(templatesDir, `${key}.tpl`));
    return true;
  } catch {
    return false;
  }
}

// Rendering
/** The template file for a key with its placeholders filled. */
export async function renderTemplate(key: string, vars: TemplateVars): Promise<string> {
  const raw = await readFile(join(templatesDir, `${key}.tpl`), "utf8");
  return fillPlaceholders(raw, vars);
}

/** The idea as JSX text: quotes, braces and angle brackets escaped so a template can place it in markup. */
export function jsxText(text: string): string {
  const map: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;", "{": "&#123;", "}": "&#125;" };
  return text.replace(/[&<>"'{}]/g, (c) => map[c] ?? c);
}

/** The placeholders of a template text replaced; unknown braces are left alone. */
export function fillPlaceholders(raw: string, vars: TemplateVars): string {
  return raw.replace(/\{\{(name|idea|idea_jsx)\}\}/g, (_, k: string) => (k === "idea_jsx" ? jsxText(vars.idea) : vars[k as keyof TemplateVars]));
}

/** Which of these keys have no template file. Used before writing anything. */
export async function missingTemplates(keys: Iterable<string>): Promise<string[]> {
  const missing: string[] = [];
  for (const k of new Set(keys)) if (!(await templateExists(k))) missing.push(k);
  return missing.sort();
}
